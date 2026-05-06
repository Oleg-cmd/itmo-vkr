import { createDirectorySchema, addFieldSchema, updateFieldMetaSchema } from '@/modules/catalog/validators/catalog.validators';

describe('createDirectorySchema', () => {
  it('accepts valid name and displayName', () => {
    const result = createDirectorySchema.safeParse({ name: 'my_table', displayName: 'My Table' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.kind).toBe('custom');
  });

  it('rejects name starting with digit', () => {
    const result = createDirectorySchema.safeParse({ name: '1bad', displayName: 'Bad' });
    expect(result.success).toBe(false);
  });

  it('rejects name with uppercase letters', () => {
    const result = createDirectorySchema.safeParse({ name: 'MyTable', displayName: 'My' });
    expect(result.success).toBe(false);
  });

  it('rejects name with special characters', () => {
    const result = createDirectorySchema.safeParse({ name: 'my-table', displayName: 'My' });
    expect(result.success).toBe(false);
  });

  it('rejects name longer than 63 chars', () => {
    const name = 'a' + 'b'.repeat(63);
    const result = createDirectorySchema.safeParse({ name, displayName: 'D' });
    expect(result.success).toBe(false);
  });

  it('accepts custom kind', () => {
    const result = createDirectorySchema.safeParse({ name: 'tbl', displayName: 'T', kind: 'crm' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.kind).toBe('crm');
  });

  it('rejects empty displayName', () => {
    const result = createDirectorySchema.safeParse({ name: 'tbl', displayName: '' });
    expect(result.success).toBe(false);
  });
});

describe('addFieldSchema', () => {
  it('accepts valid field definition', () => {
    const result = addFieldSchema.safeParse({ name: 'email', type: 'text' });
    expect(result.success).toBe(true);
  });

  it('accepts all valid column types', () => {
    const types = ['text', 'integer', 'bigint', 'numeric', 'boolean', 'date', 'timestamptz', 'jsonb'];
    for (const type of types) {
      const result = addFieldSchema.safeParse({ name: 'col', type });
      expect(result.success).toBe(true);
    }
  });

  it('rejects invalid column type', () => {
    const result = addFieldSchema.safeParse({ name: 'col', type: 'varchar' });
    expect(result.success).toBe(false);
  });

  it('rejects invalid field name', () => {
    const result = addFieldSchema.safeParse({ name: 'My Field', type: 'text' });
    expect(result.success).toBe(false);
  });

  it('accepts optional fields', () => {
    const result = addFieldSchema.safeParse({
      name: 'budget',
      type: 'numeric',
      displayName: 'Budget',
      notNull: true,
      defaultValue: '0',
    });
    expect(result.success).toBe(true);
  });
});

describe('updateFieldMetaSchema', () => {
  it('accepts displayName update', () => {
    const result = updateFieldMetaSchema.safeParse({ displayName: 'New Name' });
    expect(result.success).toBe(true);
  });

  it('accepts sortOrder update', () => {
    const result = updateFieldMetaSchema.safeParse({ sortOrder: 5 });
    expect(result.success).toBe(true);
  });

  it('accepts isVisible update', () => {
    const result = updateFieldMetaSchema.safeParse({ isVisible: false });
    expect(result.success).toBe(true);
  });

  it('rejects empty object (no fields to update)', () => {
    const result = updateFieldMetaSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('rejects negative sortOrder', () => {
    const result = updateFieldMetaSchema.safeParse({ sortOrder: -1 });
    expect(result.success).toBe(false);
  });

  it('accepts multiple fields at once', () => {
    const result = updateFieldMetaSchema.safeParse({ displayName: 'X', isVisible: true, sortOrder: 2 });
    expect(result.success).toBe(true);
  });
});
