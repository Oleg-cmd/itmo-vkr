import { type TestScenario, api, expect, assertStep, type TestContext } from './types';

export const tenantIsolation: TestScenario = {
  name: 'Tenant Isolation',
  group: 'Security',
  steps: [
    assertStep('Bootstrap tenant B', async (ctx) => {
      const ctxB: TestContext = { cloudId: 'test-tenant-isolation-b', state: {} };
      ctx.state.tenantB = 'test-tenant-isolation-b';
      const r = await api(ctxB, 'POST', '/api/v1/tenants/bootstrap');
      expect(r.status < 300, `Bootstrap failed: ${r.status}`);
      return r;
    }),

    assertStep('Create company in tenant A', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies', { name: 'Tenant A Secret Corp' });
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      ctx.state.companyAId = (r.data as Record<string, unknown>).id;
      return r;
    }),

    assertStep('List companies in tenant B — should not see A\'s data', async (ctx) => {
      const ctxB: TestContext = { cloudId: ctx.state.tenantB as string, state: {} };
      const r = await api(ctxB, 'GET', '/api/v1/crm/companies?page=1&limit=100');
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: Record<string, unknown>[] };
      const found = raw.data.some((c) => c.name === 'Tenant A Secret Corp');
      expect(!found, 'Tenant B should NOT see Tenant A data');
      return r;
    }),

    assertStep('Create company in tenant B — different data', async (ctx) => {
      const ctxB: TestContext = { cloudId: ctx.state.tenantB as string, state: {} };
      const r = await api(ctxB, 'POST', '/api/v1/crm/companies', { name: 'Tenant B Only Corp' });
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      ctx.state.companyBId = (r.data as Record<string, unknown>).id;
      return r;
    }),

    assertStep('List in A — should not contain B\'s data', async (ctx) => {
      const r = await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=100');
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const raw = r.raw as { data: Record<string, unknown>[] };
      const found = raw.data.some((c) => c.name === 'Tenant B Only Corp');
      expect(!found, 'Tenant A should NOT see Tenant B data');
      return r;
    }),

    assertStep('Resolve reference from A — works', async (ctx) => {
      const r = await api(ctx, 'GET', `/api/v1/platform/resolve?ref=crm:companies:${ctx.state.companyAId}`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as { displayName: string };
      expect(data.displayName === 'Tenant A Secret Corp', `Wrong name: ${data.displayName}`);
      return r;
    }),
  ],

  cleanup: async (ctx) => {
    if (ctx.state.companyAId) await api(ctx, 'DELETE', `/api/v1/crm/companies/${ctx.state.companyAId}`);
    if (ctx.state.companyBId) {
      const ctxB: TestContext = { cloudId: ctx.state.tenantB as string, state: {} };
      await api(ctxB, 'DELETE', `/api/v1/crm/companies/${ctx.state.companyBId}`);
    }
  },
};
