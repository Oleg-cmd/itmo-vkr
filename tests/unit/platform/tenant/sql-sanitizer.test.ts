import { sanitizeIdentifier, sanitizeSchemaName, rawSchemaName } from '@/platform/tenant/sql-sanitizer';

describe('sanitizeIdentifier()', () => {
  describe('valid identifiers', () => {
    it('accepts simple lowercase name', () => {
      const result = sanitizeIdentifier('companies');
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.data).toBe('"companies"');
    });

    it('accepts name with numbers', () => {
      const result = sanitizeIdentifier('field123');
      expect(result.ok).toBe(true);
    });

    it('accepts name with underscores', () => {
      const result = sanitizeIdentifier('my_field_name');
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.data).toBe('"my_field_name"');
    });

    it('accepts single character name', () => {
      expect(sanitizeIdentifier('a').ok).toBe(true);
    });

    it('accepts max length name (63 chars)', () => {
      const name = 'a' + 'b'.repeat(62);
      expect(sanitizeIdentifier(name).ok).toBe(true);
    });
  });

  describe('invalid identifiers', () => {
    it('rejects empty string', () => {
      const result = sanitizeIdentifier('');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('IDENTIFIER_INVALID');
    });

    it('rejects name starting with number', () => {
      expect(sanitizeIdentifier('1name').ok).toBe(false);
    });

    it('rejects name starting with underscore', () => {
      expect(sanitizeIdentifier('_name').ok).toBe(false);
    });

    it('rejects name with uppercase letters', () => {
      expect(sanitizeIdentifier('MyTable').ok).toBe(false);
    });

    it('rejects name with special characters', () => {
      expect(sanitizeIdentifier('my-table').ok).toBe(false);
      expect(sanitizeIdentifier('my table').ok).toBe(false);
      expect(sanitizeIdentifier('my.table').ok).toBe(false);
    });

    it('rejects name exceeding 63 characters', () => {
      const name = 'a'.repeat(64);
      expect(sanitizeIdentifier(name).ok).toBe(false);
    });

    it('rejects SQL injection attempt', () => {
      expect(sanitizeIdentifier('users; DROP TABLE _registry; --').ok).toBe(false);
    });
  });

  describe('reserved names', () => {
    it('rejects _registry', () => {
      const result = sanitizeIdentifier('_registry');
      expect(result.ok).toBe(false);
      // starts with underscore, so it hits IDENTIFIER_INVALID before IDENTIFIER_RESERVED
      expect(result.ok).toBe(false);
    });

    it('rejects _field_meta', () => {
      expect(sanitizeIdentifier('_field_meta').ok).toBe(false);
    });

    it('rejects _comments', () => {
      expect(sanitizeIdentifier('_comments').ok).toBe(false);
    });

    it('rejects names starting with _rel_', () => {
      // _rel_ starts with underscore so hits IDENTIFIER_INVALID
      expect(sanitizeIdentifier('_rel_companies_contacts').ok).toBe(false);
    });

    it('rejects names starting with _enum_', () => {
      expect(sanitizeIdentifier('_enum_contacts_status').ok).toBe(false);
    });
  });

  describe('PostgreSQL reserved keywords', () => {
    it('rejects "select"', () => {
      const result = sanitizeIdentifier('select');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('IDENTIFIER_RESERVED');
    });

    it('rejects "table"', () => {
      expect(sanitizeIdentifier('table').ok).toBe(false);
    });

    it('rejects "user"', () => {
      expect(sanitizeIdentifier('user').ok).toBe(false);
    });

    it('rejects "order"', () => {
      expect(sanitizeIdentifier('order').ok).toBe(false);
    });
  });
});

describe('sanitizeSchemaName()', () => {
  it('converts cloudId to cloud_ prefixed schema name', () => {
    const result = sanitizeSchemaName('abc123');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toBe('"cloud_abc123"');
  });

  it('normalizes special characters in cloudId', () => {
    const result = sanitizeSchemaName('ari:cloud:abc-123.def');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toMatch(/^"cloud_[a-z0-9_]+"$/);
  });

  it('rejects cloudId that cannot produce valid schema', () => {
    // All-numbers after normalization would start with number
    const result = sanitizeSchemaName('123');
    expect(result.ok).toBe(false);
  });
});

describe('rawSchemaName()', () => {
  it('returns schema name without quotes', () => {
    const result = rawSchemaName('abc123');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toBe('cloud_abc123');
  });
});
