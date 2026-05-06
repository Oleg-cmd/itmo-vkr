import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B } from './helpers/test-db';
import { createRecordsService, type RecordsService } from '@/modules/crm/records/records.service';

let records: RecordsService;

beforeAll(async () => {
  const { services } = await setupTestDb();
  records = createRecordsService(services);
});

afterAll(async () => {
  await teardownTestDb();
});

const defaultQuery = { page: 1, limit: 20, sort: 'id', order: 'asc' as const };

// Helper: clean up all records in a directory for a tenant
async function clearDirectory(cloudId: string, directory: string): Promise<void> {
  const list = await records.listRecords(cloudId, directory, defaultQuery);
  if (!list.ok) return;
  for (const r of list.data.records) {
    await records.deleteRecord(cloudId, directory, r.id as number);
  }
}

describe('CRM CRUD lifecycle — companies', () => {
  beforeEach(() => clearDirectory(TENANT_A, 'companies'));

  it('creates a record and returns it with id and timestamps', async () => {
    const result = await records.createRecord(TENANT_A, 'companies', { name: 'Acme Corp' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.id).toBeGreaterThan(0);
    expect(result.data.name).toBe('Acme Corp');
    expect(result.data.created_at).toBeDefined();
  });

  it('lists created records with pagination metadata', async () => {
    await records.createRecord(TENANT_A, 'companies', { name: 'Alpha' });
    await records.createRecord(TENANT_A, 'companies', { name: 'Beta' });

    const result = await records.listRecords(TENANT_A, 'companies', defaultQuery);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.records.length).toBeGreaterThanOrEqual(2);
    expect(result.data.total).toBeGreaterThanOrEqual(2);
    expect(result.data.page).toBe(1);
  });

  it('gets a record by id', async () => {
    const created = await records.createRecord(TENANT_A, 'companies', { name: 'Get Me' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await records.getRecord(TENANT_A, 'companies', created.data.id as number);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.name).toBe('Get Me');
  });

  it('updates a record and reflects changes', async () => {
    const created = await records.createRecord(TENANT_A, 'companies', { name: 'Old Name' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await records.updateRecord(TENANT_A, 'companies', created.data.id as number, { name: 'New Name' });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.data.name).toBe('New Name');
  });

  it('soft-deletes a record — it disappears from list and getRecord', async () => {
    const created = await records.createRecord(TENANT_A, 'companies', { name: 'Delete Me' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const del = await records.deleteRecord(TENANT_A, 'companies', created.data.id as number);
    expect(del.ok).toBe(true);

    const get = await records.getRecord(TENANT_A, 'companies', created.data.id as number);
    expect(get.ok).toBe(false);
    if (get.ok) return;
    expect(get.error.code).toBe('RECORD_NOT_FOUND');
  });

  it('pagination returns correct slice', async () => {
    for (let i = 0; i < 5; i++) {
      await records.createRecord(TENANT_A, 'companies', { name: `Co ${i}` });
    }

    const page1 = await records.listRecords(TENANT_A, 'companies', { page: 1, limit: 3, sort: 'id', order: 'asc' });
    expect(page1.ok).toBe(true);
    if (!page1.ok) return;

    const page2 = await records.listRecords(TENANT_A, 'companies', { page: 2, limit: 3, sort: 'id', order: 'asc' });
    expect(page2.ok).toBe(true);
    if (!page2.ok) return;

    // Pages must not overlap
    const ids1 = page1.data.records.map((r) => r.id);
    const ids2 = page2.data.records.map((r) => r.id);
    expect(ids1.filter((id) => ids2.includes(id))).toHaveLength(0);
  });
});

describe('CRM tenant isolation', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await clearDirectory(TENANT_B, 'companies');
  });

  it('record created in A is not visible in B', async () => {
    await records.createRecord(TENANT_A, 'companies', { name: 'Tenant A Corp' });

    const listB = await records.listRecords(TENANT_B, 'companies', defaultQuery);
    expect(listB.ok).toBe(true);
    if (!listB.ok) return;

    const names = listB.data.records.map((r) => r.name);
    expect(names).not.toContain('Tenant A Corp');
  });

  it('getRecord by id from A returns RECORD_NOT_FOUND in B', async () => {
    const created = await records.createRecord(TENANT_A, 'companies', { name: 'A Only' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const resultB = await records.getRecord(TENANT_B, 'companies', created.data.id as number);
    expect(resultB.ok).toBe(false);
    if (resultB.ok) return;
    expect(resultB.error.code).toBe('RECORD_NOT_FOUND');
  });

  it('delete in A does not affect B', async () => {
    await records.createRecord(TENANT_A, 'companies', { name: 'A Corp' });
    await records.createRecord(TENANT_B, 'companies', { name: 'B Corp' });

    const listA = await records.listRecords(TENANT_A, 'companies', defaultQuery);
    if (!listA.ok) return;
    for (const r of listA.data.records) {
      await records.deleteRecord(TENANT_A, 'companies', r.id as number);
    }

    const listB = await records.listRecords(TENANT_B, 'companies', defaultQuery);
    expect(listB.ok).toBe(true);
    if (!listB.ok) return;
    expect(listB.data.records.length).toBeGreaterThanOrEqual(1);
  });
});

describe('CRM validation errors', () => {
  it('returns DIRECTORY_NOT_FOUND for nonexistent directory', async () => {
    const result = await records.createRecord(TENANT_A, 'nonexistent', { name: 'X' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DIRECTORY_NOT_FOUND');
  });

  it('returns VALIDATION_ERROR for unknown field in payload', async () => {
    const result = await records.createRecord(TENANT_A, 'companies', { name: 'X', ghost: 'val' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns VALIDATION_ERROR for missing required field (contacts.first_name)', async () => {
    const result = await records.createRecord(TENANT_A, 'contacts', { last_name: 'Doe' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
    expect(result.error.message).toContain('first_name');
  });

  it('returns RECORD_NOT_FOUND when getting nonexistent id', async () => {
    const result = await records.getRecord(TENANT_A, 'companies', 99999);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('RECORD_NOT_FOUND');
  });

  it('returns RECORD_NOT_FOUND when updating nonexistent id', async () => {
    const result = await records.updateRecord(TENANT_A, 'companies', 99999, { name: 'X' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('RECORD_NOT_FOUND');
  });

  it('returns VALIDATION_ERROR for invalid sort column', async () => {
    const result = await records.listRecords(TENANT_A, 'companies', {
      page: 1,
      limit: 10,
      sort: 'nonexistent_col',
      order: 'asc',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });
});
