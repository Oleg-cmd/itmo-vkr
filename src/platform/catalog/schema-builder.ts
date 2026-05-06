import type { PoolClient } from 'pg';
import type { BootstrapEntityDef, ColumnDef } from '@/platform/types';
import { sanitizeIdentifier } from '@/platform/tenant/sql-sanitizer';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('schema-builder');

// Whitelist of allowed column types → PostgreSQL types
const COLUMN_TYPE_MAP: Record<string, string> = {
  text: 'TEXT',
  integer: 'INTEGER',
  bigint: 'BIGINT',
  numeric: 'NUMERIC',
  boolean: 'BOOLEAN',
  date: 'DATE',
  timestamptz: 'TIMESTAMPTZ',
  jsonb: 'JSONB',
};

// System columns added to every entity table automatically
const SYSTEM_COLUMNS = [
  '"id" SERIAL PRIMARY KEY',
  '"is_deleted" BOOLEAN NOT NULL DEFAULT false',
  '"deleted_at" TIMESTAMPTZ',
  '"created_at" TIMESTAMPTZ NOT NULL DEFAULT now()',
  '"updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()',
];

const SYSTEM_COLUMN_NAMES = new Set(['id', 'is_deleted', 'deleted_at', 'created_at', 'updated_at']);

const MAX_COLUMNS_PER_TABLE = 100;

// Builds SQL column definition from a ColumnDef
function buildColumnSql(col: ColumnDef): Result<string> {
  const safeCol = sanitizeIdentifier(col.name);
  if (!safeCol.ok) return safeCol;

  const pgType = COLUMN_TYPE_MAP[col.type];
  if (!pgType) {
    return err(ErrorCodes.FIELD_TYPE_INVALID, `Unknown column type: "${col.type}"`);
  }

  let def = `${safeCol.data} ${pgType}`;
  if (col.notNull) def += ' NOT NULL';
  if (col.defaultValue) def += ` DEFAULT ${col.defaultValue}`;
  return ok(def);
}

// Creates a table with system columns + user columns, registers in _registry and _field_meta.
// Idempotent — uses IF NOT EXISTS.
export async function createTable(
  client: PoolClient,
  directory: string,
  columns: ColumnDef[],
  meta: { displayName: string; kind: string; module: string; isFixed: boolean },
): Promise<Result<void>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;

  // Build user column definitions
  const colSqls: string[] = [];
  for (const col of columns) {
    if (SYSTEM_COLUMN_NAMES.has(col.name)) {
      return err(ErrorCodes.FIELD_PROTECTED, `Cannot define system column: "${col.name}"`);
    }
    const colSql = buildColumnSql(col);
    if (!colSql.ok) return colSql;
    colSqls.push(colSql.data);
  }

  // System columns: id first, then user columns, then audit columns
  const allCols = [SYSTEM_COLUMNS[0], ...colSqls, ...SYSTEM_COLUMNS.slice(1)];

  await client.query(
    `CREATE TABLE IF NOT EXISTS ${safeTable.data} (${allCols.join(', ')})`,
  );

  // Partial indexes for active records — cover common query patterns
  await client.query(
    `CREATE INDEX IF NOT EXISTS "idx_${directory}_active" ON ${safeTable.data} ("id") WHERE "is_deleted" = false`,
  );
  await client.query(
    `CREATE INDEX IF NOT EXISTS "idx_${directory}_created" ON ${safeTable.data} ("created_at") WHERE "is_deleted" = false`,
  );
  await client.query(
    `CREATE INDEX IF NOT EXISTS "idx_${directory}_updated" ON ${safeTable.data} ("updated_at") WHERE "is_deleted" = false`,
  );

  // GIN trigram indexes for text columns on fixed entities — enables fast ILIKE %value%
  if (meta.isFixed) {
    for (const col of columns) {
      if (col.type === 'text') {
        const safeCol = sanitizeIdentifier(col.name);
        if (safeCol.ok) {
          await client.query(
            `CREATE INDEX IF NOT EXISTS "idx_${directory}_${col.name}_trgm" ON ${safeTable.data} USING gin (${safeCol.data} gin_trgm_ops)`,
          );
        }
      }
    }
  }

  // Register in _registry
  await client.query(
    `INSERT INTO _registry (directory, display_name, kind, module, is_fixed)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (directory) DO NOTHING`,
    [directory, meta.displayName, meta.kind, meta.module, meta.isFixed],
  );

  // Register field metadata
  let sortOrder = 0;
  for (const col of columns) {
    await client.query(
      `INSERT INTO _field_meta (directory, column_name, display_name, sort_order, is_required)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (directory, column_name) DO NOTHING`,
      [directory, col.name, col.displayName ?? col.name, sortOrder++, col.notNull ?? false],
    );
  }

  log.info({ directory, columnCount: columns.length }, 'Table created');
  return ok(undefined);
}

// Adds a column to an existing table. Registers in _field_meta.
export async function addColumn(
  client: PoolClient,
  directory: string,
  column: ColumnDef,
): Promise<Result<void>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;

  if (SYSTEM_COLUMN_NAMES.has(column.name)) {
    return err(ErrorCodes.FIELD_PROTECTED, `Cannot add system column: "${column.name}"`);
  }

  // Check field limit. Note: information_schema.columns.table_name is a PG built-in.
  const countRes = await client.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1`,
    [directory],
  );
  if (parseInt(countRes.rows[0]?.count ?? '0', 10) >= MAX_COLUMNS_PER_TABLE) {
    return err(ErrorCodes.FIELD_LIMIT_EXCEEDED, `Table "${directory}" has reached the column limit (${MAX_COLUMNS_PER_TABLE})`);
  }

  const colSql = buildColumnSql(column);
  if (!colSql.ok) return colSql;

  await client.query(`ALTER TABLE ${safeTable.data} ADD COLUMN ${colSql.data}`);

  // Get next sort_order
  const sortRes = await client.query<{ max_order: number | null }>(
    'SELECT MAX(sort_order) as max_order FROM _field_meta WHERE directory = $1',
    [directory],
  );
  const nextOrder = (sortRes.rows[0]?.max_order ?? -1) + 1;

  await client.query(
    `INSERT INTO _field_meta (directory, column_name, display_name, sort_order, is_required)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (directory, column_name) DO NOTHING`,
    [directory, column.name, column.displayName ?? column.name, nextOrder, column.notNull ?? false],
  );

  log.info({ directory, columnName: column.name }, 'Column added');
  return ok(undefined);
}

// Drops a column from a table. Removes from _field_meta. Protects system columns.
export async function dropColumn(
  client: PoolClient,
  directory: string,
  columnName: string,
): Promise<Result<void>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;

  const safeCol = sanitizeIdentifier(columnName);
  if (!safeCol.ok) return safeCol;

  if (SYSTEM_COLUMN_NAMES.has(columnName)) {
    return err(ErrorCodes.FIELD_PROTECTED, `Cannot drop system column: "${columnName}"`);
  }

  await client.query(`ALTER TABLE ${safeTable.data} DROP COLUMN ${safeCol.data}`);
  await client.query(
    'DELETE FROM _field_meta WHERE directory = $1 AND column_name = $2',
    [directory, columnName],
  );

  log.info({ directory, columnName }, 'Column dropped');
  return ok(undefined);
}

// Drops a table and cleans up _registry, _field_meta, and any junction/enum tables.
export async function dropTable(
  client: PoolClient,
  directory: string,
): Promise<Result<void>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;

  await client.query(`DROP TABLE IF EXISTS ${safeTable.data} CASCADE`);
  await client.query('DELETE FROM _registry WHERE directory = $1', [directory]);
  await client.query('DELETE FROM _field_meta WHERE directory = $1', [directory]);

  // Clean up junction tables referencing this table. pg_tables.tablename is a PG built-in.
  const junctions = await client.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = current_schema() AND tablename LIKE $1`,
    [`_rel_%${directory}%`],
  );
  for (const row of junctions.rows) {
    await client.query(`DROP TABLE IF EXISTS "${row.tablename}" CASCADE`);
  }

  log.info({ directory }, 'Table dropped');
  return ok(undefined);
}

// Creates all entity tables for a bootstrap definition.
// Used during tenant bootstrap for registered modules.
export async function createBootstrapEntity(
  client: PoolClient,
  entity: BootstrapEntityDef,
  moduleName: string,
): Promise<Result<void>> {
  return createTable(client, entity.directory, entity.columns, {
    displayName: entity.displayName,
    kind: entity.kind,
    module: moduleName,
    isFixed: entity.isFixed,
  });
}
