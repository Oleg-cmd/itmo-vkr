import { Pool } from 'pg';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('legacy-pool');

let pool: Pool | null = null;

function getLegacyConfig(): Result<{ host: string; port: number; database: string; user: string; password: string }> {
  const host = process.env['LEGACY_DB_HOST'] ?? '';
  const database = process.env['LEGACY_DB_NAME'] ?? '';
  const user = process.env['LEGACY_DB_USER'] ?? '';
  const password = process.env['LEGACY_DB_PASSWORD'] ?? '';

  if (!host || !database || !user) {
    return err(ErrorCodes.MIGRATION_LEGACY_UNAVAILABLE, 'Legacy database not configured');
  }

  return ok({
    host,
    port: parseInt(process.env['LEGACY_DB_PORT'] ?? '5432', 10),
    database,
    user,
    password,
  });
}

export function getLegacyPool(): Result<Pool> {
  if (pool) return ok(pool);

  const cfg = getLegacyConfig();
  if (!cfg.ok) return cfg;

  pool = new Pool({
    ...cfg.data,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });

  log.info({ host: cfg.data.host, database: cfg.data.database }, 'Legacy pool initialized');
  return ok(pool);
}

export async function closeLegacyPool(): Promise<void> {
  if (!pool) return;
  await pool.end();
  pool = null;
  log.info('Legacy pool closed');
}

// For testing: inject a pool directly
export function setLegacyPool(p: Pool): void {
  pool = p;
}
