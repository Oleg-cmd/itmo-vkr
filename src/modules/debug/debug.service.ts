import type { PoolClient } from 'pg';
import { getPool } from '@/platform/tenant/pool';
import { rawSchemaName } from '@/platform/tenant/sql-sanitizer';
import { withTenantContext } from '@/platform/tenant/tenant-manager';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
interface TenantInfo {
  cloud_id: string;
  schema_name: string;
  is_active: boolean;
  installed_at: string;
}

interface ColumnInfo {
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}

interface FkInfo {
  from_table: string;
  from_column: string;
  to_table: string;
}

interface IndexInfo {
  tablename: string;
  indexname: string;
  indexdef: string;
}

interface TableSchema {
  directory: string;
  columns: ColumnInfo[];
  foreignKeys: FkInfo[];
  indexes: IndexInfo[];
}

async function listTenants(): Promise<Result<TenantInfo[]>> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    const res = await client.query<TenantInfo>(
      'SELECT cloud_id, schema_name, is_active, installed_at::text FROM public.tenants ORDER BY installed_at',
    );
    return ok(res.rows);
  } finally {
    client.release();
  }
}

// Reads tenant schema via information_schema/pg_catalog — column `table_name` here
// is a PostgreSQL built-in, not our application column.
async function getTenantSchema(cloudId: string): Promise<Result<TableSchema[]>> {
  const schemaResult = rawSchemaName(cloudId);
  if (!schemaResult.ok) return schemaResult;
  const schema = schemaResult.data;

  const pool = getPool();
  const client = await pool.connect();
  try {
    const tables = await client.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = $1 AND table_type = 'BASE TABLE' ORDER BY table_name`,
      [schema],
    );

    const columns = await client.query<ColumnInfo & { table_name: string }>(
      `SELECT table_name, column_name, data_type, is_nullable, column_default
       FROM information_schema.columns WHERE table_schema = $1
       ORDER BY table_name, ordinal_position`,
      [schema],
    );

    const fks = await client.query<FkInfo>(
      `SELECT kcu.table_name AS from_table, kcu.column_name AS from_column,
              ccu.table_name AS to_table
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
       JOIN information_schema.constraint_column_usage ccu
         ON tc.constraint_name = ccu.constraint_name
       WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = $1`,
      [schema],
    );

    const indexes = await client.query<IndexInfo>(
      'SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = $1',
      [schema],
    );

    // Group by table
    const result: TableSchema[] = tables.rows.map((t) => ({
      directory: t.table_name,
      columns: columns.rows.filter((c) => c.table_name === t.table_name),
      foreignKeys: fks.rows.filter((f) => f.from_table === t.table_name),
      indexes: indexes.rows.filter((i) => i.tablename === t.table_name),
    }));

    return ok(result);
  } finally {
    client.release();
  }
}

async function getRegistry(cloudId: string): Promise<Result<Record<string, unknown>[]>> {
  return withTenantContext(cloudId, async (client) => {
    const res = await client.query('SELECT * FROM _registry ORDER BY directory');
    return ok(res.rows);
  });
}

async function getFieldMeta(
  cloudId: string,
  directory?: string,
): Promise<Result<Record<string, unknown>[]>> {
  return withTenantContext(cloudId, async (client) => {
    if (directory) {
      const res = await client.query(
        'SELECT * FROM _field_meta WHERE directory = $1 ORDER BY sort_order',
        [directory],
      );
      return ok(res.rows);
    }
    const res = await client.query('SELECT * FROM _field_meta ORDER BY directory, sort_order');
    return ok(res.rows);
  });
}

// Validates directory exists in _registry before querying — prevents injection
async function validateDirectory(client: PoolClient, directory: string): Promise<boolean> {
  const res = await client.query<{ exists: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM _registry WHERE directory = $1)',
    [directory],
  );
  return res.rows[0]?.exists ?? false;
}

async function getTableRecords(
  cloudId: string,
  directory: string,
  page: number,
  limit: number,
): Promise<Result<{ records: Record<string, unknown>[]; total: number; page: number; limit: number }>> {
  return withTenantContext(cloudId, async (client) => {
    if (!(await validateDirectory(client, directory))) {
      return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found in registry`);
    }

    const countRes = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "${directory}"`,
    );
    const total = parseInt(countRes.rows[0]?.count ?? '0', 10);
    const offset = (page - 1) * limit;

    const res = await client.query(
      `SELECT * FROM "${directory}" ORDER BY id LIMIT $1 OFFSET $2`,
      [limit, offset],
    );

    return ok({ records: res.rows, total, page, limit });
  });
}

async function getTableCount(
  cloudId: string,
  directory: string,
): Promise<Result<{ count: number }>> {
  return withTenantContext(cloudId, async (client) => {
    if (!(await validateDirectory(client, directory))) {
      return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found in registry`);
    }

    const res = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "${directory}"`,
    );
    return ok({ count: parseInt(res.rows[0]?.count ?? '0', 10) });
  });
}

export function createDebugService() {
  return {
    listTenants,
    getTenantSchema,
    getRegistry,
    getFieldMeta,
    getTableRecords,
    getTableCount,
  };
}

export type DebugService = ReturnType<typeof createDebugService>;
