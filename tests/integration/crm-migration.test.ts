import { Pool } from 'pg';
import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B, getTestPool } from './helpers/test-db';
import { createMigrationService, type MigrationService } from '@/modules/crm/migration/migration.service';
import { setLegacyPool } from '@/modules/crm/migration/legacy/legacy-pool';

let migration: MigrationService;
let legacyPool: Pool;

// Creates legacy EAV tables in the test database (simulates Connect CRM)
async function setupLegacyTables(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS fieldtypes (
        id SERIAL PRIMARY KEY,
        name VARCHAR NOT NULL,
        basic BOOLEAN DEFAULT false,
        company BOOLEAN DEFAULT false,
        contact BOOLEAN DEFAULT false,
        list BOOLEAN DEFAULT false,
        tx BOOLEAN DEFAULT false
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS entities (
        id SERIAL PRIMARY KEY,
        name VARCHAR NOT NULL,
        "clientKey" VARCHAR NOT NULL,
        list BOOLEAN,
        multiselect BOOLEAN
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS entityfields (
        id SERIAL PRIMARY KEY,
        entityid INTEGER REFERENCES entities(id),
        title VARCHAR NOT NULL,
        "clientKey" VARCHAR NOT NULL,
        istitle BOOLEAN DEFAULT false,
        isshown BOOLEAN DEFAULT true,
        issystem BOOLEAN DEFAULT false,
        isdescription BOOLEAN DEFAULT false,
        isrequired BOOLEAN DEFAULT false,
        relatedentityid INTEGER,
        "order" INTEGER DEFAULT 0,
        fieldtypeid INTEGER REFERENCES fieldtypes(id),
        entitytabid INTEGER,
        "createdAt" TIMESTAMPTZ DEFAULT now(),
        "updatedAt" TIMESTAMPTZ DEFAULT now()
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS entityrow (
        id SERIAL PRIMARY KEY,
        "clientKey" VARCHAR NOT NULL,
        "order" INTEGER,
        entityid INTEGER REFERENCES entities(id),
        "createdAt" TIMESTAMPTZ DEFAULT now(),
        "updatedAt" TIMESTAMPTZ DEFAULT now()
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS entityrowdata (
        id SERIAL PRIMARY KEY,
        "clientKey" VARCHAR NOT NULL,
        value VARCHAR,
        entityfieldid INTEGER REFERENCES entityfields(id),
        rowid INTEGER REFERENCES entityrow(id),
        "createdAt" TIMESTAMPTZ DEFAULT now(),
        "updatedAt" TIMESTAMPTZ DEFAULT now()
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS relations (
        id SERIAL PRIMARY KEY,
        "clientKey" VARCHAR NOT NULL,
        entityhostid INTEGER,
        entityguestid INTEGER,
        rowhostid INTEGER,
        rowguestid INTEGER,
        "createdAt" TIMESTAMPTZ DEFAULT now(),
        "updatedAt" TIMESTAMPTZ DEFAULT now()
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS jiracustomfields (
        id SERIAL PRIMARY KEY,
        "clientKey" VARCHAR NOT NULL,
        customfieldname VARCHAR,
        entityid INTEGER,
        entityfieldid INTEGER
      )
    `);
  } finally {
    client.release();
  }
}

// Populate legacy tables with test data
async function seedLegacyData(pool: Pool, clientKey: string): Promise<void> {
  const client = await pool.connect();
  try {
    // Field types
    await client.query(`INSERT INTO fieldtypes (id, name, basic) VALUES (1, 'Text', true), (2, 'Number', true), (3, 'Checkbox', true) ON CONFLICT DO NOTHING`);

    // Entities: company + a custom directory
    const companyRes = await client.query<{ id: number }>(
      `INSERT INTO entities (name, "clientKey", list, multiselect) VALUES ('company', $1, null, null) RETURNING id`, [clientKey],
    );
    const companyId = companyRes.rows[0]!.id;

    const customRes = await client.query<{ id: number }>(
      `INSERT INTO entities (name, "clientKey", list, multiselect) VALUES ('projects', $1, false, null) RETURNING id`, [clientKey],
    );
    const customId = customRes.rows[0]!.id;

    // Fields for company
    const nameFieldRes = await client.query<{ id: number }>(
      `INSERT INTO entityfields (entityid, title, "clientKey", istitle, isshown, issystem, isrequired, "order", fieldtypeid)
       VALUES ($1, 'Name', $2, true, true, false, true, 0, 1) RETURNING id`, [companyId, clientKey],
    );
    const nameFieldId = nameFieldRes.rows[0]!.id;

    const revenueFieldRes = await client.query<{ id: number }>(
      `INSERT INTO entityfields (entityid, title, "clientKey", istitle, isshown, issystem, isrequired, "order", fieldtypeid)
       VALUES ($1, 'Revenue', $2, false, true, false, false, 1, 2) RETURNING id`, [companyId, clientKey],
    );
    const revenueFieldId = revenueFieldRes.rows[0]!.id;

    // Fields for custom entity
    const projNameRes = await client.query<{ id: number }>(
      `INSERT INTO entityfields (entityid, title, "clientKey", istitle, isshown, issystem, isrequired, "order", fieldtypeid)
       VALUES ($1, 'Project Name', $2, true, true, false, true, 0, 1) RETURNING id`, [customId, clientKey],
    );
    const projNameFieldId = projNameRes.rows[0]!.id;

    const activeRes = await client.query<{ id: number }>(
      `INSERT INTO entityfields (entityid, title, "clientKey", istitle, isshown, issystem, isrequired, "order", fieldtypeid)
       VALUES ($1, 'Active', $2, false, true, false, false, 1, 3) RETURNING id`, [customId, clientKey],
    );
    const activeFieldId = activeRes.rows[0]!.id;

    // Entity rows (records) for company
    const row1Res = await client.query<{ id: number }>(
      `INSERT INTO entityrow ("clientKey", entityid) VALUES ($1, $2) RETURNING id`, [clientKey, companyId],
    );
    const row1Id = row1Res.rows[0]!.id;

    const row2Res = await client.query<{ id: number }>(
      `INSERT INTO entityrow ("clientKey", entityid) VALUES ($1, $2) RETURNING id`, [clientKey, companyId],
    );
    const row2Id = row2Res.rows[0]!.id;

    // Entity rows for custom
    const row3Res = await client.query<{ id: number }>(
      `INSERT INTO entityrow ("clientKey", entityid) VALUES ($1, $2) RETURNING id`, [clientKey, customId],
    );
    const row3Id = row3Res.rows[0]!.id;

    // Row data (EAV values)
    await client.query(
      `INSERT INTO entityrowdata ("clientKey", value, entityfieldid, rowid) VALUES
       ($1, 'Acme Corp', $2, $3),
       ($1, '1000000', $4, $3),
       ($1, 'Globex Inc', $2, $5),
       ($1, '500000', $4, $5),
       ($1, 'Alpha Project', $6, $7),
       ($1, 'true', $8, $7)`,
      [clientKey, nameFieldId, row1Id, revenueFieldId, row2Id, projNameFieldId, row3Id, activeFieldId],
    );

    // Relations: company row1 ↔ custom row3
    await client.query(
      `INSERT INTO relations ("clientKey", entityhostid, entityguestid, rowhostid, rowguestid)
       VALUES ($1, $2, $3, $4, $5)`,
      [clientKey, companyId, customId, row1Id, row3Id],
    );
  } finally {
    client.release();
  }
}

async function cleanupLegacyData(pool: Pool, clientKey: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(`DELETE FROM relations WHERE "clientKey" = $1`, [clientKey]);
    await client.query(`DELETE FROM entityrowdata WHERE "clientKey" = $1`, [clientKey]);
    await client.query(`DELETE FROM entityrow WHERE "clientKey" = $1`, [clientKey]);
    await client.query(`DELETE FROM entityfields WHERE "clientKey" = $1`, [clientKey]);
    await client.query(`DELETE FROM entities WHERE "clientKey" = $1`, [clientKey]);
    await client.query(`DELETE FROM public.migration_mapping WHERE cloud_id IN ($1, $2)`, [TENANT_A, TENANT_B]);
  } finally {
    client.release();
  }
}

const TEST_CLIENT_KEY = 'test-legacy-client';

beforeAll(async () => {
  const { services } = await setupTestDb();
  legacyPool = getTestPool();

  // Use the same pool as "legacy" — simulates legacy tables in the same PG instance
  setLegacyPool(legacyPool);

  await setupLegacyTables(legacyPool);
  migration = createMigrationService(services);
});

afterAll(async () => {
  await cleanupLegacyData(legacyPool, TEST_CLIENT_KEY);
  await teardownTestDb();
});

describe('Migration — prepare', () => {
  beforeEach(async () => {
    await cleanupLegacyData(legacyPool, TEST_CLIENT_KEY);
    await seedLegacyData(legacyPool, TEST_CLIENT_KEY);
  });

  it('returns migration plan with entity details', async () => {
    const result = await migration.prepare(TENANT_A, TEST_CLIENT_KEY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.clientKey).toBe(TEST_CLIENT_KEY);
    expect(result.data.entities.length).toBeGreaterThanOrEqual(2);
    expect(result.data.totalRecords).toBe(3);
    expect(result.data.totalRelations).toBe(1);

    const companyPlan = result.data.entities.find((e) => e.targetDirectory === 'companies');
    expect(companyPlan).toBeDefined();
    expect(companyPlan!.action).toBe('use_existing');
    expect(companyPlan!.recordCount).toBe(2);

    const customPlan = result.data.entities.find((e) => e.targetDirectory === 'projects');
    expect(customPlan).toBeDefined();
    expect(customPlan!.action).toBe('create_directory');
    expect(customPlan!.recordCount).toBe(1);
  });

  it('returns MIGRATION_CLIENT_NOT_FOUND for unknown clientKey', async () => {
    const result = await migration.prepare(TENANT_A, 'nonexistent-client');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('MIGRATION_CLIENT_NOT_FOUND');
  });
});

describe('Migration — execute', () => {
  beforeEach(async () => {
    await cleanupLegacyData(legacyPool, TEST_CLIENT_KEY);
    await seedLegacyData(legacyPool, TEST_CLIENT_KEY);
  });

  it('migrates known entities to existing tables', async () => {
    const result = await migration.execute(TENANT_A, TEST_CLIENT_KEY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.migratedRecords).toBeGreaterThanOrEqual(2);
    expect(result.data.durationMs).toBeGreaterThan(0);
  });

  it('creates custom directory for unknown entities', async () => {
    const result = await migration.execute(TENANT_A, TEST_CLIENT_KEY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Check status shows the custom entity
    const status = await migration.getStatus(TENANT_A);
    expect(status.ok).toBe(true);
    if (!status.ok) return;
    expect(status.data.entities['projects']).toBe(1);
  });

  it('is idempotent — re-execute skips already migrated records', async () => {
    const first = await migration.execute(TENANT_A, TEST_CLIENT_KEY);
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = await migration.execute(TENANT_A, TEST_CLIENT_KEY);
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    expect(second.data.skippedRecords).toBe(first.data.migratedRecords);
    expect(second.data.migratedRecords).toBe(0);
  });

  it('migrates relations as junction links', async () => {
    const result = await migration.execute(TENANT_A, TEST_CLIENT_KEY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.migratedRelations).toBe(1);
  });
});

describe('Migration — status', () => {
  beforeEach(async () => {
    await cleanupLegacyData(legacyPool, TEST_CLIENT_KEY);
    await seedLegacyData(legacyPool, TEST_CLIENT_KEY);
  });

  it('returns correct counts per entity type', async () => {
    await migration.execute(TENANT_A, TEST_CLIENT_KEY);

    const status = await migration.getStatus(TENANT_A);
    expect(status.ok).toBe(true);
    if (!status.ok) return;

    expect(status.data.isMigrated).toBe(true);
    expect(status.data.entities['companies']).toBe(2);
    expect(status.data.totalRecords).toBeGreaterThanOrEqual(3);
  });

  it('returns empty status for non-migrated tenant', async () => {
    const status = await migration.getStatus('non-existent-cloud');
    expect(status.ok).toBe(true);
    if (!status.ok) return;

    expect(status.data.isMigrated).toBe(false);
    expect(status.data.totalRecords).toBe(0);
  });
});

describe('Migration — tenant isolation', () => {
  beforeEach(async () => {
    await cleanupLegacyData(legacyPool, TEST_CLIENT_KEY);
    await seedLegacyData(legacyPool, TEST_CLIENT_KEY);
  });

  it('migration in tenant A does not affect tenant B status', async () => {
    await migration.execute(TENANT_A, TEST_CLIENT_KEY);

    const statusB = await migration.getStatus(TENANT_B);
    expect(statusB.ok).toBe(true);
    if (!statusB.ok) return;
    expect(statusB.data.isMigrated).toBe(false);
    expect(statusB.data.totalRecords).toBe(0);
  });
});
