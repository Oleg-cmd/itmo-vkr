import {
  setupTestDb,
  teardownTestDb,
  getTestPool,
  TENANT_A,
  TENANT_B,
} from './helpers/test-db';
import { withTenantContext } from '@/platform/tenant/tenant-manager';
import { rawSchemaName } from '@/platform/tenant/sql-sanitizer';

beforeAll(async () => {
  await setupTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Tenant isolation', () => {
  it('creates separate schemas for each tenant', async () => {
    const pool = getTestPool();

    const result = await pool.query<{ schema_name: string }>(
      'SELECT schema_name FROM public.tenants WHERE cloud_id = ANY($1) ORDER BY cloud_id',
      [[TENANT_A, TENANT_B]],
    );

    expect(result.rows).toHaveLength(2);

    const schemaA = rawSchemaName(TENANT_A);
    const schemaB = rawSchemaName(TENANT_B);
    expect(schemaA.ok && schemaA.data).toBe(result.rows[0].schema_name);
    expect(schemaB.ok && schemaB.data).toBe(result.rows[1].schema_name);
  });

  it('bootstraps CRM directories in each tenant', async () => {
    // 5 fixed CRM directories — system tables (_comments, _jira_links) are created by
    // the platform layer but not registered in _registry.
    const expected = ['companies', 'contacts', 'contracts', 'financial_records', 'products'];

    // Check tenant A
    const dirsA = await withTenantContext(TENANT_A, async (client) => {
      const res = await client.query<{ directory: string }>(
        'SELECT directory FROM _registry ORDER BY directory',
      );
      return res.rows.map((r) => r.directory);
    });
    expect(dirsA).toEqual(expected);

    // Check tenant B
    const dirsB = await withTenantContext(TENANT_B, async (client) => {
      const res = await client.query<{ directory: string }>(
        'SELECT directory FROM _registry ORDER BY directory',
      );
      return res.rows.map((r) => r.directory);
    });
    expect(dirsB).toEqual(expected);
  });

  it('registers field metadata for bootstrap columns', async () => {
    const fields = await withTenantContext(TENANT_A, async (client) => {
      const res = await client.query<{ directory: string; column_name: string }>(
        'SELECT directory, column_name FROM _field_meta ORDER BY directory, sort_order',
      );
      return res.rows;
    });

    // companies has at least the bootstrap column: name
    const companyFields = fields.filter((f) => f.directory === 'companies');
    expect(companyFields.map((f) => f.column_name)).toContain('name');

    // contacts has 4 columns
    const contactFields = fields.filter((f) => f.directory === 'contacts');
    expect(contactFields.map((f) => f.column_name)).toEqual([
      'first_name',
      'last_name',
      'email',
      'phone',
    ]);
  });

  it('marks CRM directories as fixed with correct module', async () => {
    const registry = await withTenantContext(TENANT_A, async (client) => {
      const res = await client.query<{ directory: string; module: string; is_fixed: boolean }>(
        'SELECT directory, module, is_fixed FROM _registry ORDER BY directory',
      );
      return res.rows;
    });

    for (const row of registry) {
      expect(row.module).toBe('crm');
      expect(row.is_fixed).toBe(true);
    }
  });

  it('isolates data between tenants — insert in A, absent in B', async () => {
    // Insert a record in tenant A
    await withTenantContext(TENANT_A, async (client) => {
      await client.query(
        'INSERT INTO "companies" ("name") VALUES ($1)',
        ['Acme Corp'],
      );
    });

    // Verify it exists in A
    const countA = await withTenantContext(TENANT_A, async (client) => {
      const res = await client.query<{ count: string }>(
        'SELECT COUNT(*) as count FROM "companies" WHERE "is_deleted" = false',
      );
      return parseInt(res.rows[0].count, 10);
    });
    expect(countA).toBeGreaterThanOrEqual(1);

    // Verify tenant B has zero records
    const countB = await withTenantContext(TENANT_B, async (client) => {
      const res = await client.query<{ count: string }>(
        'SELECT COUNT(*) as count FROM "companies" WHERE "is_deleted" = false',
      );
      return parseInt(res.rows[0].count, 10);
    });
    expect(countB).toBe(0);
  });

  it('SET LOCAL does not leak across connections', async () => {
    const pool = getTestPool();

    // Run a tenant context operation
    await withTenantContext(TENANT_A, async (client) => {
      await client.query('SELECT 1');
    });

    // A new connection should have default search_path (public)
    const client = await pool.connect();
    try {
      const res = await client.query<{ search_path: string }>('SHOW search_path');
      const searchPath = res.rows[0].search_path;
      // Should NOT contain any cloud_ schema
      expect(searchPath).not.toContain('cloud_');
    } finally {
      client.release();
    }
  });

  it('bootstrap is idempotent — second call does not fail', async () => {
    const { bootstrapTenant } = await import('@/platform/tenant/tenant-manager');
    const { getTestPlatform } = await import('./helpers/test-db');

    // Second bootstrap should succeed without errors
    await expect(bootstrapTenant(TENANT_A, getTestPlatform())).resolves.not.toThrow();
  });

  it('creates system tables (_registry, _field_meta, _comments, _jira_links)', async () => {
    const tables = await withTenantContext(TENANT_A, async (client) => {
      const res = await client.query<{ tablename: string }>(
        `SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY tablename`,
      );
      return res.rows.map((r) => r.tablename);
    });

    expect(tables).toContain('_registry');
    expect(tables).toContain('_field_meta');
    expect(tables).toContain('_comments');
    expect(tables).toContain('_jira_links');
  });

  it('creates entity tables with system columns (id, is_deleted, created_at, updated_at)', async () => {
    const columns = await withTenantContext(TENANT_A, async (client) => {
      const res = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'companies'
         ORDER BY ordinal_position`,
      );
      return res.rows.map((r) => r.column_name);
    });

    expect(columns).toContain('id');
    expect(columns).toContain('name');
    expect(columns).toContain('is_deleted');
    expect(columns).toContain('deleted_at');
    expect(columns).toContain('created_at');
    expect(columns).toContain('updated_at');
  });
});
