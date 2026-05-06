import { mapFieldType, castValue } from '@/modules/crm/migration/transformers/field-type-map';

describe('mapFieldType', () => {
  it('maps known text types', () => {
    expect(mapFieldType('Text')).toBe('text');
    expect(mapFieldType('Email')).toBe('text');
    expect(mapFieldType('Phone')).toBe('text');
    expect(mapFieldType('URL')).toBe('text');
    expect(mapFieldType('Textarea')).toBe('text');
  });

  it('maps numeric types', () => {
    expect(mapFieldType('Number')).toBe('integer');
    expect(mapFieldType('Decimal')).toBe('numeric');
    expect(mapFieldType('Currency')).toBe('numeric');
    expect(mapFieldType('Percent')).toBe('numeric');
  });

  it('maps boolean types', () => {
    expect(mapFieldType('Checkbox')).toBe('boolean');
    expect(mapFieldType('Boolean')).toBe('boolean');
  });

  it('maps date types', () => {
    expect(mapFieldType('Date')).toBe('date');
    expect(mapFieldType('DateTime')).toBe('timestamptz');
  });

  it('maps special types', () => {
    expect(mapFieldType('Related')).toBe('integer');
    expect(mapFieldType('List')).toBe('text');
    expect(mapFieldType('MultiList')).toBe('jsonb');
  });

  it('defaults unknown types to text', () => {
    expect(mapFieldType('SomeWeirdType')).toBe('text');
    expect(mapFieldType(null)).toBe('text');
  });

  it('is case-insensitive', () => {
    expect(mapFieldType('TEXT')).toBe('text');
    expect(mapFieldType('number')).toBe('integer');
  });
});

describe('castValue', () => {
  it('casts integer values', () => {
    expect(castValue('42', 'integer')).toBe(42);
    expect(castValue('abc', 'integer')).toBeNull();
    expect(castValue('', 'integer')).toBeNull();
    expect(castValue(null, 'integer')).toBeNull();
  });

  it('casts numeric values', () => {
    expect(castValue('3.14', 'numeric')).toBeCloseTo(3.14);
    expect(castValue('abc', 'numeric')).toBeNull();
  });

  it('casts boolean values', () => {
    expect(castValue('true', 'boolean')).toBe(true);
    expect(castValue('1', 'boolean')).toBe(true);
    expect(castValue('false', 'boolean')).toBe(false);
    expect(castValue('0', 'boolean')).toBe(false);
  });

  it('passes text through', () => {
    expect(castValue('hello', 'text')).toBe('hello');
    expect(castValue('', 'text')).toBe('');
    expect(castValue(null, 'text')).toBeNull();
  });

  it('parses jsonb values', () => {
    expect(castValue('{"a":1}', 'jsonb')).toEqual({ a: 1 });
    expect(castValue('[1,2]', 'jsonb')).toEqual([1, 2]);
    expect(castValue('invalid', 'jsonb')).toBeNull();
  });

  it('passes date strings through', () => {
    expect(castValue('2024-01-15', 'date')).toBe('2024-01-15');
    expect(castValue('2024-01-15T10:30:00Z', 'timestamptz')).toBe('2024-01-15T10:30:00Z');
  });
});
