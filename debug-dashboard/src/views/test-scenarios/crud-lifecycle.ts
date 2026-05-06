import { type TestScenario, api, expect, assertStep } from './types';

export const crudLifecycle: TestScenario = {
  name: 'Full CRUD Lifecycle',
  group: 'Core',
  steps: [
    assertStep('Create company', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies', { name: 'CRUD Test Corp' });
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      const data = r.data as Record<string, unknown>;
      expect(typeof data.id === 'number', 'Response should have numeric id');
      ctx.state.companyId = data.id;
      return r;
    }),

    assertStep('Get by ID', async (ctx) => {
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.companyId}`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as Record<string, unknown>;
      expect(data.name === 'CRUD Test Corp', `Name mismatch: ${String(data.name)}`);
      return r;
    }),

    assertStep('Update name', async (ctx) => {
      const r = await api(ctx, 'PUT', `/api/v1/crm/companies/${ctx.state.companyId}`, { name: 'Updated Corp' });
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as Record<string, unknown>;
      expect(data.name === 'Updated Corp', 'Name should be updated');
      return r;
    }),

    assertStep('List companies — contains updated record', async (ctx) => {
      const r = await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=100');
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: Record<string, unknown>[] };
      const found = raw.data.some((c) => c.id === ctx.state.companyId && c.name === 'Updated Corp');
      expect(found, 'Updated company should appear in list');
      return r;
    }),

    assertStep('Delete company', async (ctx) => {
      const r = await api(ctx, 'DELETE', `/api/v1/crm/companies/${ctx.state.companyId}`);
      expect(r.status === 204, `Expected 204, got ${r.status}`);
      return r;
    }),

    assertStep('Get deleted — should 404', async (ctx) => {
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.companyId}`);
      expect(r.status === 404, `Expected 404 for deleted record, got ${r.status}`);
      return r;
    }),
  ],
};
