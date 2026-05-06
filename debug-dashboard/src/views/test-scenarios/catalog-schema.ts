import { type TestScenario, api, expect, assertStep } from './types';

export const catalogSchema: TestScenario = {
  name: 'Catalog: Dynamic Schema',
  group: 'Catalog',
  steps: [
    assertStep('List directories — at least 5', async (ctx) => {
      const r = await api(ctx, 'GET', '/api/v1/catalog/directories');
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const dirs = r.data as unknown[];
      // 5 fixed CRM directories (companies, contacts, contracts, products, financial_records).
      // System tables (_comments, _jira_links) are owned by the platform layer, not registered in _registry.
      expect(dirs.length >= 5, `Expected >= 5 directories, got ${dirs.length}`);
      return r;
    }),

    assertStep('Add revenue field (numeric) to companies', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/catalog/directories/companies/fields', {
        name: 'test_revenue', type: 'numeric', displayName: 'Test Revenue',
      });
      expect(r.status === 201 || r.status === 200, `Expected 201/200, got ${r.status}`);
      return r;
    }),

    assertStep('Get schema — revenue field exists', async (ctx) => {
      const r = await api(ctx, 'GET', '/api/v1/catalog/directories/companies');
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as { fields: { columnName: string; dataType: string }[] };
      const field = data.fields.find((f) => f.columnName === 'test_revenue');
      expect(!!field, 'test_revenue field should exist');
      expect(field?.dataType === 'numeric', `Expected numeric, got ${field?.dataType}`);
      return r;
    }),

    assertStep('Create company with revenue', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies', { name: 'Rich Corp', test_revenue: 999999 });
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      ctx.state.richId = (r.data as Record<string, unknown>).id;
      return r;
    }),

    assertStep('Query by revenue (gt filter)', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies/query', {
        filter: { logicOperator: 'AND', conditions: [{ field: 'test_revenue', operator: 'gt', value: 500000 }] },
        page: 1, limit: 20, sort: 'id', order: 'asc',
      });
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: Record<string, unknown>[] };
      const found = raw.data.some((c) => c.id === ctx.state.richId);
      expect(found, 'Rich Corp should appear in gt filter results');
      return r;
    }),

    assertStep('Delete revenue field', async (ctx) => {
      const r = await api(ctx, 'DELETE', '/api/v1/catalog/directories/companies/fields/test_revenue');
      expect(r.status === 200 || r.status === 204, `Expected 200/204, got ${r.status}`);
      return r;
    }),

    assertStep('Get schema — revenue field gone', async (ctx) => {
      const r = await api(ctx, 'GET', '/api/v1/catalog/directories/companies');
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as { fields: { columnName: string }[] };
      const field = data.fields.find((f) => f.columnName === 'test_revenue');
      expect(!field, 'test_revenue field should be gone');
      return r;
    }),
  ],

  cleanup: async (ctx) => {
    if (ctx.state.richId) {
      await api(ctx, 'DELETE', `/api/v1/crm/companies/${ctx.state.richId}`);
    }
  },
};
