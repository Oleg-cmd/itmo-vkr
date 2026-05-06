import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B } from './helpers/test-db';
import { createRecordsService, type RecordsService } from '@/modules/crm/records/records.service';
import type { FilterGroup } from '@/platform/catalog/filter-builder';

let records: RecordsService;

beforeAll(async () => {
  const { services } = await setupTestDb();
  records = createRecordsService(services);
});

afterAll(async () => {
  await teardownTestDb();
});

const baseOptions = { page: 1, limit: 20, sort: 'id', order: 'asc' as const };

async function clearDirectory(cloudId: string, directory: string): Promise<void> {
  const list = await records.listRecords(cloudId, directory, baseOptions);
  if (!list.ok) return;
  for (const r of list.data.records) {
    await records.deleteRecord(cloudId, directory, r.id as number);
  }
}

describe('POST /:dir/query — scalar operators', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await records.createRecord(TENANT_A, 'companies', { name: 'Acme Corp' });
    await records.createRecord(TENANT_A, 'companies', { name: 'Beta Ltd' });
    await records.createRecord(TENANT_A, 'companies', { name: 'Acme Industries' });
  });

  it('equals — returns only exact match', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'name', operator: 'equals', value: 'Acme Corp' }],
    };
    const result = await records.queryRecords(TENANT_A, 'companies', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(1);
    expect(result.data.records[0]?.name).toBe('Acme Corp');
  });

  it('notEquals — excludes exact match', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'name', operator: 'notEquals', value: 'Beta Ltd' }],
    };
    const result = await records.queryRecords(TENANT_A, 'companies', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const names = result.data.records.map((r) => r.name);
    expect(names).not.toContain('Beta Ltd');
    expect(names).toContain('Acme Corp');
  });

  it('contains — case-insensitive substring match', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'name', operator: 'contains', value: 'acme' }],
    };
    const result = await records.queryRecords(TENANT_A, 'companies', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(2);
    for (const r of result.data.records) {
      expect(String(r.name).toLowerCase()).toContain('acme');
    }
  });

  it('startsWith — matches prefix', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'name', operator: 'startsWith', value: 'Acme' }],
    };
    const result = await records.queryRecords(TENANT_A, 'companies', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(2);
  });

  it('endsWith — matches suffix', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'name', operator: 'endsWith', value: 'Ltd' }],
    };
    const result = await records.queryRecords(TENANT_A, 'companies', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(1);
    expect(result.data.records[0]?.name).toBe('Beta Ltd');
  });
});

describe('POST /:dir/query — numeric operators', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'financial_records');
    await records.createRecord(TENANT_A, 'financial_records', { title: 'Low', amount: 10 });
    await records.createRecord(TENANT_A, 'financial_records', { title: 'Mid', amount: 50 });
    await records.createRecord(TENANT_A, 'financial_records', { title: 'High', amount: 100 });
  });

  it('gt — greater than', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'amount', operator: 'gt', value: 50 }],
    };
    const result = await records.queryRecords(TENANT_A, 'financial_records', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(1);
    expect(result.data.records[0]?.title).toBe('High');
  });

  it('lt — less than', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'amount', operator: 'lt', value: 50 }],
    };
    const result = await records.queryRecords(TENANT_A, 'financial_records', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(1);
    expect(result.data.records[0]?.title).toBe('Low');
  });

  it('between — inclusive range', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'amount', operator: 'between', value: [10, 50] }],
    };
    const result = await records.queryRecords(TENANT_A, 'financial_records', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(2);
  });

  it('isAnyOf — matches any value in array', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'amount', operator: 'isAnyOf', value: [10, 100] }],
    };
    const result = await records.queryRecords(TENANT_A, 'financial_records', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(2);
    const titles = result.data.records.map((r) => r.title);
    expect(titles).toContain('Low');
    expect(titles).toContain('High');
  });
});

describe('POST /:dir/query — isEmpty / isNotEmpty', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'contacts');
    await records.createRecord(TENANT_A, 'contacts', { first_name: 'Alice', email: 'alice@test.com' });
    await records.createRecord(TENANT_A, 'contacts', { first_name: 'Bob' }); // email is NULL
  });

  it('isNotEmpty — returns records where email is set', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'email', operator: 'isNotEmpty' }],
    };
    const result = await records.queryRecords(TENANT_A, 'contacts', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const names = result.data.records.map((r) => r.first_name);
    expect(names).toContain('Alice');
    expect(names).not.toContain('Bob');
  });

  it('isEmpty — returns records where email is null', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'email', operator: 'isEmpty' }],
    };
    const result = await records.queryRecords(TENANT_A, 'contacts', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const names = result.data.records.map((r) => r.first_name);
    expect(names).toContain('Bob');
    expect(names).not.toContain('Alice');
  });
});

describe('POST /:dir/query — logic operators and nested groups', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'contacts');
    await records.createRecord(TENANT_A, 'contacts', { first_name: 'Alice', last_name: 'Smith', email: 'alice@corp.com' });
    await records.createRecord(TENANT_A, 'contacts', { first_name: 'Bob', last_name: 'Smith', email: 'bob@personal.com' });
    await records.createRecord(TENANT_A, 'contacts', { first_name: 'Carol', last_name: 'Jones', email: 'carol@corp.com' });
  });

  it('AND — both conditions must match', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [
        { field: 'last_name', operator: 'equals', value: 'Smith' },
        { field: 'email', operator: 'contains', value: 'corp' },
      ],
    };
    const result = await records.queryRecords(TENANT_A, 'contacts', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Only Alice: Smith AND corp email
    expect(result.data.records).toHaveLength(1);
    expect(result.data.records[0]?.first_name).toBe('Alice');
  });

  it('OR — either condition matches', async () => {
    const filter: FilterGroup = {
      logicOperator: 'OR',
      conditions: [
        { field: 'first_name', operator: 'equals', value: 'Alice' },
        { field: 'first_name', operator: 'equals', value: 'Carol' },
      ],
    };
    const result = await records.queryRecords(TENANT_A, 'contacts', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.records).toHaveLength(2);
    const names = result.data.records.map((r) => r.first_name);
    expect(names).toContain('Alice');
    expect(names).toContain('Carol');
  });

  it('nested group — (last_name=Smith AND email contains corp) OR first_name=Carol', async () => {
    const filter: FilterGroup = {
      logicOperator: 'OR',
      conditions: [
        {
          logicOperator: 'AND',
          conditions: [
            { field: 'last_name', operator: 'equals', value: 'Smith' },
            { field: 'email', operator: 'contains', value: 'corp' },
          ],
        },
        { field: 'first_name', operator: 'equals', value: 'Carol' },
      ],
    };
    const result = await records.queryRecords(TENANT_A, 'contacts', { ...baseOptions, filter });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Alice (Smith + corp) + Carol
    expect(result.data.records).toHaveLength(2);
    const names = result.data.records.map((r) => r.first_name);
    expect(names).toContain('Alice');
    expect(names).toContain('Carol');
    expect(names).not.toContain('Bob');
  });
});

describe('POST /:dir/query — empty filter', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await records.createRecord(TENANT_A, 'companies', { name: 'Alpha' });
    await records.createRecord(TENANT_A, 'companies', { name: 'Beta' });
  });

  it('undefined filter returns all records', async () => {
    const result = await records.queryRecords(TENANT_A, 'companies', { ...baseOptions });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.total).toBeGreaterThanOrEqual(2);
  });
});

describe('POST /:dir/query — tenant isolation', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await clearDirectory(TENANT_B, 'companies');
    await records.createRecord(TENANT_A, 'companies', { name: 'A Corp' });
    await records.createRecord(TENANT_B, 'companies', { name: 'B Corp' });
  });

  it('filter in A does not return records from B', async () => {
    const filter: FilterGroup = {
      logicOperator: 'AND',
      conditions: [{ field: 'name', operator: 'contains', value: 'Corp' }],
    };
    const resultA = await records.queryRecords(TENANT_A, 'companies', { ...baseOptions, filter });
    expect(resultA.ok).toBe(true);
    if (!resultA.ok) return;

    const namesA = resultA.data.records.map((r) => r.name);
    expect(namesA).toContain('A Corp');
    expect(namesA).not.toContain('B Corp');
  });
});
