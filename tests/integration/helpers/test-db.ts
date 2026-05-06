import { Pool } from 'pg';
import { Platform } from '@/platform/platform';
import { CrmModule } from '@/modules/crm';
import { CatalogModule } from '@/modules/catalog';
import { bootstrapTenant } from '@/platform/tenant/tenant-manager';
import { rawSchemaName } from '@/platform/tenant/sql-sanitizer';
import { closePool } from '@/platform/tenant/pool';
import type { PlatformServices } from '@/platform/types';

// Two test tenants for isolation testing
export const TENANT_A = 'test-cloud-aaa';
export const TENANT_B = 'test-cloud-bbb';

let pool: Pool | null = null;
let platform: Platform | null = null;

export function getTestPool(): Pool {
  if (!pool) throw new Error('Test pool not initialized — call setupTestDb first');
  return pool;
}

export function getTestPlatform(): Platform {
  if (!platform) throw new Error('Test platform not initialized — call setupTestDb first');
  return platform;
}

export async function setupTestDb(): Promise<{ services: PlatformServices }> {
  pool = new Pool({
    host: process.env['DB_HOST'],
    port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
    database: process.env['DB_NAME'],
    user: process.env['DB_USER'],
    password: process.env['DB_PASSWORD'],
  });

  // Run public schema migrations inline (idempotent)
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        filename    TEXT PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.tenants (
        cloud_id        TEXT PRIMARY KEY,
        schema_name     TEXT NOT NULL UNIQUE,
        schema_version  INTEGER NOT NULL DEFAULT 1,
        installed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        is_active       BOOLEAN NOT NULL DEFAULT true
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.migration_mapping (
        id           SERIAL PRIMARY KEY,
        cloud_id     TEXT NOT NULL REFERENCES public.tenants(cloud_id),
        entity_type  TEXT NOT NULL,
        legacy_id    TEXT NOT NULL,
        new_id       INTEGER NOT NULL,
        migrated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (cloud_id, entity_type, legacy_id)
      )
    `);
    await client.query(
      `CREATE INDEX IF NOT EXISTS idx_migration_mapping_cloud ON public.migration_mapping(cloud_id, entity_type)`,
    );
  } finally {
    client.release();
  }

  // Set up platform with CRM + Catalog modules
  platform = new Platform();
  platform.register(CrmModule);
  platform.register(CatalogModule);

  // Ensure getPool() in tenant-manager connects to the test DB
  process.env['DB_NAME'] = process.env['DB_NAME'] ?? 'crm_forge';
  process.env['DB_USER'] = process.env['DB_USER'] ?? 'postgres';
  process.env['DB_PASSWORD'] = process.env['DB_PASSWORD'] ?? 'postgres';

  // Bootstrap both test tenants
  await bootstrapTenant(TENANT_A, platform);
  await bootstrapTenant(TENANT_B, platform);

  return { services: platform.buildServices() };
}

export async function teardownTestDb(): Promise<void> {
  if (!pool) return;

  const client = await pool.connect();
  try {
    // Drop test tenant schemas
    for (const tenantId of [TENANT_A, TENANT_B]) {
      const result = rawSchemaName(tenantId);
      if (result.ok) {
        await client.query(`DROP SCHEMA IF EXISTS "${result.data}" CASCADE`);
      }
    }
    // Clean up tenant records
    await client.query('DELETE FROM public.tenants WHERE cloud_id IN ($1, $2)', [
      TENANT_A,
      TENANT_B,
    ]);
  } finally {
    client.release();
  }

  await pool.end();
  pool = null;
  platform = null;

  // Close the singleton pool used by withTenantContext
  await closePool();
}
