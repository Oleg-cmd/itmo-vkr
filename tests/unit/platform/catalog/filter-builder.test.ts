import { buildFilterClause, type FilterGroup } from '@/platform/catalog/filter-builder';

function build(filter: FilterGroup): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const result = buildFilterClause(filter, params);
  if (!result.ok) throw new Error(result.error.message);
  return { sql: result.data, params };
}

function buildSafe(filter: FilterGroup) {
  const params: unknown[] = [];
  return buildFilterClause(filter, params);
}

// --- Scalar operators ---

describe('scalar operators', () => {
  it('equals → col = $n', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'name', operator: 'equals', value: 'Acme' }] });
    expect(sql).toContain('"name" = $1');
    expect(params).toEqual(['Acme']);
  });

  it('notEquals → col <> $n', () => {
    const { sql } = build({ logicOperator: 'AND', conditions: [{ field: 'status', operator: 'notEquals', value: 'active' }] });
    expect(sql).toContain('"status" <> $1');
  });

  it('gt / lt / gte / lte', () => {
    for (const op of ['gt', 'lt', 'gte', 'lte'] as const) {
      const { sql } = build({ logicOperator: 'AND', conditions: [{ field: 'amount', operator: op, value: 100 }] });
      expect(sql).toMatch(/"amount"/);
    }
  });
});

// --- Text search operators ---

describe('text operators', () => {
  it('contains → ILIKE %value%', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'name', operator: 'contains', value: 'corp' }] });
    expect(sql).toContain('ILIKE $1');
    expect(params[0]).toBe('%corp%');
  });

  it('notContains → NOT ILIKE %value%', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'name', operator: 'notContains', value: 'test' }] });
    expect(sql).toContain('NOT ILIKE');
    expect(params[0]).toBe('%test%');
  });

  it('startsWith → ILIKE value%', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'name', operator: 'startsWith', value: 'Ac' }] });
    expect(params[0]).toBe('Ac%');
  });

  it('endsWith → ILIKE %value', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'name', operator: 'endsWith', value: 'me' }] });
    expect(params[0]).toBe('%me');
  });

  it('isEmpty → IS NULL OR = empty string, no params', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'email', operator: 'isEmpty' }] });
    expect(sql).toContain('IS NULL');
    expect(params).toHaveLength(0);
  });

  it('isNotEmpty → IS NOT NULL AND <> empty string, no params', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'email', operator: 'isNotEmpty' }] });
    expect(sql).toContain('IS NOT NULL');
    expect(params).toHaveLength(0);
  });
});

// --- Multi-value operators ---

describe('multi-value operators', () => {
  it('isAnyOf → col = ANY($n) with array param', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'status', operator: 'isAnyOf', value: ['a', 'b'] }] });
    expect(sql).toContain('= ANY($1)');
    expect(params[0]).toEqual(['a', 'b']);
  });

  it('isAnyOf returns error for non-array value', () => {
    const result = buildSafe({ logicOperator: 'AND', conditions: [{ field: 'status', operator: 'isAnyOf', value: 'not-array' }] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });

  it('between → col >= $n AND col <= $m', () => {
    const { sql, params } = build({ logicOperator: 'AND', conditions: [{ field: 'amount', operator: 'between', value: [10, 100] }] });
    expect(sql).toContain('>= $1');
    expect(sql).toContain('<= $2');
    expect(params).toEqual([10, 100]);
  });

  it('between returns error for non-array value', () => {
    const result = buildSafe({ logicOperator: 'AND', conditions: [{ field: 'amount', operator: 'between', value: 50 }] });
    expect(result.ok).toBe(false);
  });
});

// --- Logic operators & grouping ---

describe('logic operators', () => {
  it('AND joins conditions with AND', () => {
    const { sql } = build({
      logicOperator: 'AND',
      conditions: [
        { field: 'name', operator: 'equals', value: 'Acme' },
        { field: 'status', operator: 'equals', value: 'active' },
      ],
    });
    expect(sql).toContain('AND');
    expect(sql).not.toContain('OR');
  });

  it('OR joins conditions with OR', () => {
    const { sql } = build({
      logicOperator: 'OR',
      conditions: [
        { field: 'name', operator: 'equals', value: 'A' },
        { field: 'name', operator: 'equals', value: 'B' },
      ],
    });
    expect(sql).toContain('OR');
  });

  it('nested group: (A AND B) OR C', () => {
    const { sql } = build({
      logicOperator: 'OR',
      conditions: [
        {
          logicOperator: 'AND',
          conditions: [
            { field: 'name', operator: 'contains', value: 'corp' },
            { field: 'status', operator: 'equals', value: 'active' },
          ],
        },
        { field: 'created_at', operator: 'gt', value: '2024-01-01' },
      ],
    });
    // Inner group should be wrapped in parens
    expect(sql).toMatch(/\(.*AND.*\).*OR/s);
  });

  it('multiple params are assigned correct $n indices', () => {
    const { params } = build({
      logicOperator: 'AND',
      conditions: [
        { field: 'a', operator: 'equals', value: 'x' },
        { field: 'b', operator: 'equals', value: 'y' },
        { field: 'c', operator: 'equals', value: 'z' },
      ],
    });
    expect(params).toEqual(['x', 'y', 'z']);
  });
});

// --- Limits & safety ---

describe('limits and safety', () => {
  it('returns empty string for undefined filter', () => {
    const params: unknown[] = [];
    const result = buildFilterClause(undefined, params);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toBe('');
  });

  it('returns empty string for empty conditions array', () => {
    const params: unknown[] = [];
    const result = buildFilterClause({ logicOperator: 'AND', conditions: [] }, params);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toBe('');
  });

  it('returns VALIDATION_ERROR for depth > 3', () => {
    const deep: FilterGroup = {
      logicOperator: 'AND', conditions: [{
        logicOperator: 'AND', conditions: [{
          logicOperator: 'AND', conditions: [{
            logicOperator: 'AND', conditions: [{ field: 'name', operator: 'equals', value: 'x' }],
          }],
        }],
      }],
    };
    const result = buildSafe(deep);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns VALIDATION_ERROR for invalid field name (SQL injection attempt)', () => {
    const result = buildSafe({ logicOperator: 'AND', conditions: [{ field: 'users; DROP TABLE--', operator: 'equals', value: 'x' }] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('IDENTIFIER_INVALID');
  });

  it('returns VALIDATION_ERROR when conditions exceed MAX (50)', () => {
    const conditions = Array.from({ length: 51 }, (_, i) => ({
      field: `col${i}`, operator: 'equals' as const, value: i,
    }));
    const result = buildSafe({ logicOperator: 'AND', conditions });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });
});
