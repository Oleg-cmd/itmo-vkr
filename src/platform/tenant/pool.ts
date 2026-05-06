import { Pool } from 'pg';
import { config } from '@/config';
import { createLogger } from '@/utils/logger';

const log = createLogger('pool');

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      host: config.db.host,
      port: config.db.port,
      database: config.db.name,
      user: config.db.user,
      password: config.db.password,
      max: 20,
      min: 4, // keep 4 warm connections to avoid cold-start latency
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on('error', (err) => {
      log.error({ err }, 'Unexpected error on idle PG client');
    });
  }

  return pool;
}

// Pre-warms the pool by establishing min connections. Call once at server start.
export async function warmPool(): Promise<void> {
  const p = getPool();
  const clients = [];
  for (let i = 0; i < 4; i++) {
    clients.push(await p.connect());
  }
  for (const c of clients) c.release();
  log.info('Pool warmed with 4 connections');
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    log.info('PG pool closed');
  }
}
