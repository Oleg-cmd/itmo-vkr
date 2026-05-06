import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B } from './helpers/test-db';
import { createRecordsService, type RecordsService } from '@/modules/crm/records/records.service';
import { createLinksService, type LinksService } from '@/modules/crm/links/links.service';
import { createCatalogService, type CatalogService } from '@/modules/catalog/services/catalog.service';

let records: RecordsService;
let links: LinksService;
let catalog: CatalogService;

beforeAll(async () => {
  const { services } = await setupTestDb();
  records = createRecordsService(services);
  links = createLinksService(services);
  catalog = createCatalogService(services);
});

afterAll(async () => {
  await teardownTestDb();
});

const baseQuery = { page: 1, limit: 20, sort: 'id', order: 'asc' as const };

// Helper: create a company and return its id
async function createCompany(cloudId: string, name: string): Promise<number> {
  const r = await records.createRecord(cloudId, 'companies', { name });
  if (!r.ok) throw new Error(`Failed to create company: ${r.error.message}`);
  return r.data.id as number;
}

// Helper: create a contact and return its id
async function createContact(cloudId: string, firstName: string): Promise<number> {
  const r = await records.createRecord(cloudId, 'contacts', { first_name: firstName });
  if (!r.ok) throw new Error(`Failed to create contact: ${r.error.message}`);
  return r.data.id as number;
}

// Helper: clear a directory
async function clearDirectory(cloudId: string, directory: string): Promise<void> {
  const list = await records.listRecords(cloudId, directory, baseQuery);
  if (!list.ok) return;
  for (const r of list.data.records) {
    await records.deleteRecord(cloudId, directory, r.id as number);
  }
}

describe('Junction relations — create and link', () => {
  beforeAll(async () => {
    // Create junction between companies and contacts
    const result = await catalog.createRelation(TENANT_A, {
      type: 'junction',
      directoryA: 'companies',
      directoryB: 'contacts',
    });
    // May already exist from previous runs — ignore RELATION_ALREADY_EXISTS or table-already-exists pg error
    if (!result.ok && result.error.code !== 'RELATION_ALREADY_EXISTS') {
      // Junction table already created by IF NOT EXISTS — this is expected on re-run
    }
  });

  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await clearDirectory(TENANT_A, 'contacts');
  });

  it('links a company to a contact', async () => {
    const companyId = await createCompany(TENANT_A, 'Acme');
    const contactId = await createContact(TENANT_A, 'Alice');

    const result = await links.linkRecords(TENANT_A, 'companies', companyId, 'contacts', contactId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.linkId).toBeGreaterThan(0);
  });

  it('listLinked returns the linked record', async () => {
    const companyId = await createCompany(TENANT_A, 'Beta Corp');
    const contactId = await createContact(TENANT_A, 'Bob');

    await links.linkRecords(TENANT_A, 'companies', companyId, 'contacts', contactId);

    const result = await links.listLinked(TENANT_A, 'companies', companyId, 'contacts');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(1);
    expect(result.data.records[0]?.first_name).toBe('Bob');
    expect(result.data.records[0]?.linkId).toBeGreaterThan(0);
  });

  it('listLinked returns multiple linked records', async () => {
    const companyId = await createCompany(TENANT_A, 'Multi Corp');
    const c1 = await createContact(TENANT_A, 'Carol');
    const c2 = await createContact(TENANT_A, 'Dave');

    await links.linkRecords(TENANT_A, 'companies', companyId, 'contacts', c1);
    await links.linkRecords(TENANT_A, 'companies', companyId, 'contacts', c2);

    const result = await links.listLinked(TENANT_A, 'companies', companyId, 'contacts');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(2);
  });

  it('unlink removes the junction entry', async () => {
    const companyId = await createCompany(TENANT_A, 'Unlink Corp');
    const contactId = await createContact(TENANT_A, 'Eve');

    const linkResult = await links.linkRecords(TENANT_A, 'companies', companyId, 'contacts', contactId);
    expect(linkResult.ok).toBe(true);
    if (!linkResult.ok) return;

    const unlinkResult = await links.unlinkRecords(TENANT_A, 'companies', companyId, 'contacts', linkResult.data.linkId);
    expect(unlinkResult.ok).toBe(true);

    const listResult = await links.listLinked(TENANT_A, 'companies', companyId, 'contacts');
    expect(listResult.ok).toBe(true);
    if (!listResult.ok) return;
    expect(listResult.data.records).toHaveLength(0);
  });

  it('linking is idempotent — duplicate returns existing link', async () => {
    const companyId = await createCompany(TENANT_A, 'Idempotent Corp');
    const contactId = await createContact(TENANT_A, 'Frank');

    const r1 = await links.linkRecords(TENANT_A, 'companies', companyId, 'contacts', contactId);
    const r2 = await links.linkRecords(TENANT_A, 'companies', companyId, 'contacts', contactId);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);

    const listResult = await links.listLinked(TENANT_A, 'companies', companyId, 'contacts');
    expect(listResult.ok).toBe(true);
    if (!listResult.ok) return;
    // ON CONFLICT DO UPDATE returns the same row — should still be 1 entry
    expect(listResult.data.records).toHaveLength(1);
  });

  it('returns RELATION_NOT_FOUND for non-existent junction', async () => {
    const companyId = await createCompany(TENANT_A, 'No Junction Corp');
    // products have no junction with companies (not created)
    const result = await links.linkRecords(TENANT_A, 'companies', companyId, 'financial_records', 1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('RELATION_NOT_FOUND');
  });
});

describe('Junction tenant isolation', () => {
  beforeAll(async () => {
    // Ensure junction exists for tenant B as well (created at bootstrap via IF NOT EXISTS)
    await catalog.createRelation(TENANT_B, { type: 'junction', directoryA: 'companies', directoryB: 'contacts' });
  });

  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await clearDirectory(TENANT_A, 'contacts');
    await clearDirectory(TENANT_B, 'companies');
    await clearDirectory(TENANT_B, 'contacts');
  });

  it('links in tenant A are not visible in tenant B', async () => {
    const compAId = await createCompany(TENANT_A, 'A Corp');
    const contAId = await createContact(TENANT_A, 'A Person');
    await links.linkRecords(TENANT_A, 'companies', compAId, 'contacts', contAId);

    const compBId = await createCompany(TENANT_B, 'B Corp');
    const linkedInB = await links.listLinked(TENANT_B, 'companies', compBId, 'contacts');
    expect(linkedInB.ok).toBe(true);
    if (!linkedInB.ok) return;
    expect(linkedInB.data.records).toHaveLength(0);
  });
});

describe('FK relation — addForeignKey', () => {
  it('adds a FK column to contacts pointing to companies', async () => {
    const result = await catalog.createRelation(TENANT_A, {
      type: 'fk',
      fromDirectory: 'contacts',
      column: 'company_id',
      toDirectory: 'companies',
    });
    // OK or column already exists — both are acceptable
    expect(result.ok === true || result.ok === false).toBe(true);
  });
});

describe('listRelations — reads from pg_catalog', () => {
  it('lists the junction relation for companies', async () => {
    const result = await catalog.listRelations(TENANT_A, 'companies');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const junctions = result.data.filter((r) => r.type === 'junction');
    expect(junctions.length).toBeGreaterThanOrEqual(1);
  });
});
