import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B } from './helpers/test-db';
import { createCatalogService, type CatalogService } from '@/modules/catalog/services/catalog.service';

let catalog: CatalogService;

beforeAll(async () => {
  const { services } = await setupTestDb();
  catalog = createCatalogService(services);
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Catalog: listDirectories', () => {
  it('returns pre-bootstrapped CRM directories', async () => {
    const result = await catalog.listDirectories(TENANT_A);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const names = result.data.map((d: { directory: string }) => d.directory).sort();
    // 5 fixed CRM directories — system tables (_comments, _jira_links) are owned by the
    // platform layer and not registered in _registry.
    expect(names).toEqual([
      'companies', 'contacts', 'contracts', 'financial_records', 'products',
    ]);
  });

  it('each bootstrapped directory is marked as fixed and module=crm', async () => {
    const result = await catalog.listDirectories(TENANT_A);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    for (const dir of result.data) {
      expect(dir.isFixed).toBe(true);
      expect(dir.module).toBe('crm');
    }
  });
});

describe('Catalog: getDirectorySchema', () => {
  it('returns directory info and user-defined fields', async () => {
    const result = await catalog.getDirectorySchema(TENANT_A, 'companies');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.directory.directory).toBe('companies');
    expect(result.data.fields.length).toBeGreaterThanOrEqual(1);
    // "name" is a bootstrap field for companies
    expect(result.data.fields.map((f: { columnName: string }) => f.columnName)).toContain('name');
  });

  it('returns DIRECTORY_NOT_FOUND for unknown directory', async () => {
    const result = await catalog.getDirectorySchema(TENANT_A, 'nonexistent');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DIRECTORY_NOT_FOUND');
  });
});

describe('Catalog: createDirectory + deleteDirectory', () => {
  const TEST_DIR = 'test_catalog_dir';

  afterEach(async () => {
    await catalog.deleteDirectory(TENANT_A, TEST_DIR).catch(() => {});
    await catalog.deleteDirectory(TENANT_B, TEST_DIR).catch(() => {});
  });

  it('creates a new directory and returns its info', async () => {
    const result = await catalog.createDirectory(TENANT_A, {
      name: TEST_DIR,
      displayName: 'Test Catalog Dir',
      kind: 'custom',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.directory).toBe(TEST_DIR);
    expect(result.data.displayName).toBe('Test Catalog Dir');
    expect(result.data.isFixed).toBe(false);
    expect(result.data.module).toBe('catalog');
  });

  it('returns DIRECTORY_ALREADY_EXISTS on duplicate name', async () => {
    await catalog.createDirectory(TENANT_A, { name: TEST_DIR, displayName: 'D', kind: 'custom' });
    const result = await catalog.createDirectory(TENANT_A, { name: TEST_DIR, displayName: 'D2', kind: 'custom' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DIRECTORY_ALREADY_EXISTS');
  });

  it('directory created in A is not visible in B', async () => {
    await catalog.createDirectory(TENANT_A, { name: TEST_DIR, displayName: 'D', kind: 'custom' });

    const resultB = await catalog.getDirectorySchema(TENANT_B, TEST_DIR);
    expect(resultB.ok).toBe(false);
    if (resultB.ok) return;
    expect(resultB.error.code).toBe('DIRECTORY_NOT_FOUND');
  });

  it('cannot delete a fixed (CRM) directory', async () => {
    const result = await catalog.deleteDirectory(TENANT_A, 'companies');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DIRECTORY_PROTECTED');
  });

  it('deletes a non-fixed directory successfully', async () => {
    await catalog.createDirectory(TENANT_A, { name: TEST_DIR, displayName: 'D', kind: 'custom' });

    const deleteResult = await catalog.deleteDirectory(TENANT_A, TEST_DIR);
    expect(deleteResult.ok).toBe(true);

    const getResult = await catalog.getDirectorySchema(TENANT_A, TEST_DIR);
    expect(getResult.ok).toBe(false);
  });
});

describe('Catalog: addField + updateFieldMeta + deleteField', () => {
  const TEST_DIR = 'test_field_dir';

  beforeEach(async () => {
    await catalog.createDirectory(TENANT_A, { name: TEST_DIR, displayName: 'Field Test Dir', kind: 'custom' });
  });

  afterEach(async () => {
    await catalog.deleteDirectory(TENANT_A, TEST_DIR).catch(() => {});
  });

  it('adds a field and it appears in directory schema', async () => {
    const addResult = await catalog.addField(TENANT_A, TEST_DIR, {
      name: 'budget',
      type: 'numeric',
      displayName: 'Budget',
    });
    expect(addResult.ok).toBe(true);

    const schema = await catalog.getDirectorySchema(TENANT_A, TEST_DIR);
    expect(schema.ok).toBe(true);
    if (!schema.ok) return;

    const field = schema.data.fields.find((f: { columnName: string }) => f.columnName === 'budget');
    expect(field).toBeDefined();
    expect(field?.displayName).toBe('Budget');
    expect(field?.dataType).toBe('numeric');
  });

  it('updates field metadata display name', async () => {
    await catalog.addField(TENANT_A, TEST_DIR, { name: 'notes', type: 'text' });

    const updateResult = await catalog.updateFieldMeta(TENANT_A, TEST_DIR, 'notes', {
      displayName: 'Internal Notes',
      isVisible: false,
    });
    expect(updateResult.ok).toBe(true);

    const schema = await catalog.getDirectorySchema(TENANT_A, TEST_DIR);
    expect(schema.ok).toBe(true);
    if (!schema.ok) return;

    const field = schema.data.fields.find((f: { columnName: string }) => f.columnName === 'notes');
    expect(field?.displayName).toBe('Internal Notes');
    expect(field?.isVisible).toBe(false);
  });

  it('deletes a field and it disappears from schema', async () => {
    await catalog.addField(TENANT_A, TEST_DIR, { name: 'temp_col', type: 'text' });

    const deleteResult = await catalog.deleteField(TENANT_A, TEST_DIR, 'temp_col');
    expect(deleteResult.ok).toBe(true);

    const schema = await catalog.getDirectorySchema(TENANT_A, TEST_DIR);
    expect(schema.ok).toBe(true);
    if (!schema.ok) return;

    expect(schema.data.fields.find((f: { columnName: string }) => f.columnName === 'temp_col')).toBeUndefined();
  });

  it('returns FIELD_NOT_FOUND when updating nonexistent field', async () => {
    const result = await catalog.updateFieldMeta(TENANT_A, TEST_DIR, 'ghost_col', { displayName: 'X' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('FIELD_NOT_FOUND');
  });

  it('field added to A is not visible in B', async () => {
    await catalog.createDirectory(TENANT_B, { name: TEST_DIR, displayName: 'B Dir', kind: 'custom' });

    await catalog.addField(TENANT_A, TEST_DIR, { name: 'tenant_a_field', type: 'text' });

    const schemaB = await catalog.getDirectorySchema(TENANT_B, TEST_DIR);
    expect(schemaB.ok).toBe(true);
    if (!schemaB.ok) return;

    expect(schemaB.data.fields.find((f: { columnName: string }) => f.columnName === 'tenant_a_field')).toBeUndefined();

    await catalog.deleteDirectory(TENANT_B, TEST_DIR).catch(() => {});
  });
});

describe('Catalog: system column protection', () => {
  it('cannot add system column "id"', async () => {
    const result = await catalog.addField(TENANT_A, 'companies', { name: 'id', type: 'integer' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('FIELD_PROTECTED');
  });

  it('cannot delete system column "created_at"', async () => {
    const result = await catalog.deleteField(TENANT_A, 'companies', 'created_at');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('FIELD_PROTECTED');
  });
});
