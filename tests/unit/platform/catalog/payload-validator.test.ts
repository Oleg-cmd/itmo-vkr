import { validatePayload } from '@/platform/catalog/payload-validator';
import type { FieldDescriptor } from '@/platform/catalog/payload-validator';

const fields: FieldDescriptor[] = [
  { columnName: 'name', isRequired: true, columnDefault: null },
  { columnName: 'email', isRequired: false, columnDefault: null },
  { columnName: 'status', isRequired: false, columnDefault: "'active'" },
];

describe('validatePayload', () => {
  it('accepts valid payload with all fields', () => {
    const result = validatePayload({ name: 'Acme', email: 'a@b.com' }, fields);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toEqual({ name: 'Acme', email: 'a@b.com' });
  });

  it('silently strips system columns', () => {
    const result = validatePayload({ id: 99, name: 'Acme', is_deleted: true, created_at: 'x' }, fields);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).not.toHaveProperty('id');
    expect(result.data).not.toHaveProperty('is_deleted');
    expect(result.data).not.toHaveProperty('created_at');
    expect(result.data.name).toBe('Acme');
  });

  it('returns VALIDATION_ERROR for unknown field', () => {
    const result = validatePayload({ name: 'Acme', ghost: 'value' }, fields);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
    expect(result.error.message).toContain('ghost');
  });

  it('returns VALIDATION_ERROR when required field is missing', () => {
    const result = validatePayload({ email: 'a@b.com' }, fields);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
    expect(result.error.message).toContain('name');
  });

  it('does NOT require field that has a column default', () => {
    // status has a default → not required even if isRequired=false would imply it
    const result = validatePayload({ name: 'Acme' }, fields);
    expect(result.ok).toBe(true);
  });

  it('does NOT require optional (nullable) field', () => {
    const result = validatePayload({ name: 'Acme' }, fields);
    expect(result.ok).toBe(true);
    // email is optional, should pass without it
  });

  it('accepts empty payload when no required fields exist', () => {
    const optionalFields: FieldDescriptor[] = [
      { columnName: 'note', isRequired: false, columnDefault: null },
    ];
    const result = validatePayload({}, optionalFields);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toEqual({});
  });

  it('returns VALIDATION_ERROR for required field with null value when field missing', () => {
    const strictFields: FieldDescriptor[] = [
      { columnName: 'title', isRequired: true, columnDefault: null },
    ];
    const result = validatePayload({}, strictFields);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });
});
