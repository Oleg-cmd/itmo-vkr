import { type TestScenario, api, expect, assertStep } from './types';

export const queryFilters: TestScenario = {
  name: 'Query & Filters',
  group: 'Queries',
  steps: [
    assertStep('Create 10 companies with varied names', async (ctx) => {
      const names = ['Alpha Inc', 'Beta Corp', 'Gamma LLC', 'Delta Ltd', 'Epsilon SA',
                     'Zeta GmbH', 'Eta Corp', 'Theta Inc', 'Iota LLC', 'Kappa Ltd'];
      const ids: number[] = [];
      for (const name of names) {
        const r = await api(ctx, 'POST', '/api/v1/crm/companies', { name });
        expect(r.status === 201, `Failed creating ${name}`);
        ids.push((r.data as Record<string, unknown>).id as number);
      }
      ctx.state.ids = ids;
      return { status: 201, data: `Created ${ids.length} companies`, latencyMs: 0 };
    }),

    assertStep('Equality filter — exact name match', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies/query', {
        filter: { logicOperator: 'AND', conditions: [{ field: 'name', operator: 'equals', value: 'Alpha Inc' }] },
        page: 1, limit: 20, sort: 'id', order: 'asc',
      });
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: unknown[] };
      expect(raw.data.length >= 1, 'Should find at least 1 result');
      return r;
    }),

    assertStep('Contains filter (case-insensitive)', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies/query', {
        filter: { logicOperator: 'AND', conditions: [{ field: 'name', operator: 'contains', value: 'corp' }] },
        page: 1, limit: 20, sort: 'id', order: 'asc',
      });
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: Record<string, unknown>[] };
      const allContain = raw.data.every((c) => String(c.name).toLowerCase().includes('corp'));
      expect(allContain, 'All results should contain "corp"');
      return r;
    }),

    assertStep('Nested AND/OR filter', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies/query', {
        filter: {
          logicOperator: 'OR',
          conditions: [
            { field: 'name', operator: 'startsWith', value: 'Alpha' },
            { field: 'name', operator: 'startsWith', value: 'Beta' },
          ],
        },
        page: 1, limit: 20, sort: 'id', order: 'asc',
      });
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: unknown[] };
      expect(raw.data.length >= 2, `Expected >= 2 results, got ${raw.data.length}`);
      return r;
    }),

    assertStep('isAnyOf filter', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies/query', {
        filter: { logicOperator: 'AND', conditions: [
          { field: 'name', operator: 'isAnyOf', value: ['Gamma LLC', 'Delta Ltd', 'Epsilon SA'] },
        ]},
        page: 1, limit: 20, sort: 'id', order: 'asc',
      });
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: unknown[] };
      expect(raw.data.length === 3, `Expected 3 from isAnyOf, got ${raw.data.length}`);
      return r;
    }),

    assertStep('Sort ascending vs descending', async (ctx) => {
      const asc = await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=5&sort=name&order=asc');
      const desc = await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=5&sort=name&order=desc');
      const ascNames = (asc.raw as { data: Record<string, unknown>[] }).data.map((c) => c.name);
      const descNames = (desc.raw as { data: Record<string, unknown>[] }).data.map((c) => c.name);
      expect(ascNames[0] !== descNames[0], 'Asc and desc should return different first elements');
      return asc;
    }),

    assertStep('Pagination — no overlap between pages', async (ctx) => {
      const p1 = await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=3&sort=id&order=asc');
      const p2 = await api(ctx, 'GET', '/api/v1/crm/companies?page=2&limit=3&sort=id&order=asc');
      const ids1 = (p1.raw as { data: Record<string, unknown>[] }).data.map((c) => c.id);
      const ids2 = (p2.raw as { data: Record<string, unknown>[] }).data.map((c) => c.id);
      const overlap = ids1.filter((id) => ids2.includes(id));
      expect(overlap.length === 0, `Pages should not overlap, found: ${JSON.stringify(overlap)}`);
      const total = (p1.raw as { pagination: { total: number } }).pagination.total;
      expect(total >= 10, `Total should be >= 10, got ${total}`);
      return p1;
    }),

    assertStep('Max depth filter (3 levels) — should work', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies/query', {
        filter: {
          logicOperator: 'AND',
          conditions: [{
            logicOperator: 'OR',
            conditions: [{
              logicOperator: 'AND',
              conditions: [{ field: 'name', operator: 'contains', value: 'Alpha' }],
            }],
          }],
        },
        page: 1, limit: 20, sort: 'id', order: 'asc',
      });
      expect(r.status === 200, `Expected 200 for depth-3 filter, got ${r.status}`);
      return r;
    }),
  ],

  cleanup: async (ctx) => {
    for (const id of (ctx.state.ids as number[] ?? [])) {
      await api(ctx, 'DELETE', `/api/v1/crm/companies/${id}`);
    }
  },
};
