import type { PoolClient } from 'pg';
import type { Platform } from '@/platform/platform';
import { getPool } from '@/platform/tenant/pool';
import { rawSchemaName } from '@/platform/tenant/sql-sanitizer';
import { createLogger } from '@/utils/logger';
import { ErrorCodes } from '@/utils/error-codes';

const log = createLogger('tenant-manager');

// In-memory schema name cache — avoids DB query on every request
const schemaCache = new Map<string, { schema: string; expiresAt: number }>();
const SCHEMA_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export function invalidateSchemaCache(cloudId?: string): void {
  if (cloudId) { schemaCache.delete(cloudId); } else { schemaCache.clear(); }
}

// Switches search_path to tenant schema for the duration of the transaction.
// SET LOCAL is scoped to current transaction — safe with connection pool.
export async function withTenantContext<T>(
  cloudId: string,
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const schemaResult = rawSchemaName(cloudId);
  if (!schemaResult.ok) throw new Error(schemaResult.error.message);
  const schema = schemaResult.data;

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL search_path TO "${schema}", public`);
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Transaction without tenant context — for operations on public schema
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Resolves tenant schema name from DB (cached in-memory with TTL)
export async function resolveSchema(cloudId: string): Promise<string> {
  const cached = schemaCache.get(cloudId);
  if (cached && cached.expiresAt > Date.now()) return cached.schema;

  const pool = getPool();
  const result = await pool.query<{ schema_name: string }>(
    'SELECT schema_name FROM public.tenants WHERE cloud_id = $1 AND is_active = true',
    [cloudId],
  );

  if (result.rows.length === 0) {
    const error = new Error(`Tenant not found: ${cloudId}`);
    (error as NodeJS.ErrnoException).code = ErrorCodes.TENANT_NOT_FOUND;
    throw error;
  }

  const schema = result.rows[0].schema_name;
  schemaCache.set(cloudId, { schema, expiresAt: Date.now() + SCHEMA_CACHE_TTL });
  return schema;
}

// Bootstraps a new tenant: creates schema, system tables, and module entities via SchemaBuilder.
// Idempotent — safe to call multiple times for the same cloudId.
export async function bootstrapTenant(cloudId: string, platform: Platform): Promise<void> {
  const schemaResult = rawSchemaName(cloudId);
  if (!schemaResult.ok) throw new Error(schemaResult.error.message);
  const schema = schemaResult.data;

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO public.tenants (cloud_id, schema_name)
       VALUES ($1, $2)
       ON CONFLICT (cloud_id) DO NOTHING`,
      [cloudId, schema],
    );

    await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    await client.query(`SET LOCAL search_path TO "${schema}", public`);

    await createSystemTables(client);
    await platform.bootstrapModuleEntities(client);

    invalidateSchemaCache(cloudId);
    log.info({ cloudId, schema }, 'Tenant bootstrapped');
  });
}

async function createSystemTables(client: PoolClient): Promise<void> {
  // Enable trigram extension for fast ILIKE text search (must be in public schema)
  await client.query('CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public');

  await client.query(`
    CREATE TABLE IF NOT EXISTS _registry (
      directory    TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      kind         TEXT NOT NULL DEFAULT 'custom',
      module       TEXT NOT NULL DEFAULT 'catalog',
      is_fixed     BOOLEAN NOT NULL DEFAULT false,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS _field_meta (
      id           SERIAL PRIMARY KEY,
      directory    TEXT NOT NULL REFERENCES _registry(directory) ON DELETE CASCADE,
      column_name  TEXT NOT NULL,
      display_name TEXT NOT NULL,
      sort_order   INTEGER NOT NULL DEFAULT 0,
      is_visible   BOOLEAN NOT NULL DEFAULT true,
      is_required  BOOLEAN NOT NULL DEFAULT false,
      field_kind   TEXT NOT NULL DEFAULT 'column',
      config       JSONB,
      UNIQUE (directory, column_name)
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS _comments (
      id          SERIAL PRIMARY KEY,
      directory   TEXT NOT NULL REFERENCES _registry(directory) ON DELETE CASCADE,
      record_id   INTEGER NOT NULL,
      author_id   TEXT NOT NULL,
      content     TEXT NOT NULL,
      is_deleted  BOOLEAN NOT NULL DEFAULT false,
      deleted_at  TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await client.query(
    `CREATE INDEX IF NOT EXISTS idx_comments_target ON _comments(directory, record_id) WHERE is_deleted = false`,
  );

  await client.query(`
    CREATE TABLE IF NOT EXISTS _jira_links (
      id          SERIAL PRIMARY KEY,
      directory   TEXT NOT NULL REFERENCES _registry(directory) ON DELETE CASCADE,
      record_id   INTEGER NOT NULL,
      issue_id    TEXT NOT NULL,
      is_deleted  BOOLEAN NOT NULL DEFAULT false,
      deleted_at  TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await client.query(
    `CREATE UNIQUE INDEX IF NOT EXISTS uq_jira_links_active ON _jira_links(directory, record_id, issue_id) WHERE is_deleted = false`,
  );
  await client.query(
    `CREATE INDEX IF NOT EXISTS idx_jira_links_issue ON _jira_links(issue_id) WHERE is_deleted = false`,
  );
}
