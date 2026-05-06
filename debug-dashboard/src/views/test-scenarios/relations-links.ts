import { type TestScenario, api, expect, assertStep } from './types';

export const relationsLinks: TestScenario = {
  name: 'Relations & Links',
  group: 'Relations',
  steps: [
    assertStep('Create junction (companies <-> contacts)', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/catalog/relations', {
        type: 'junction', directoryA: 'companies', directoryB: 'contacts',
      });
      // 201 if new, 200 if already exists
      expect(r.status < 300, `Expected success, got ${r.status}`);
      return r;
    }),

    assertStep('Create company', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies', { name: 'Link Test Corp' });
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      ctx.state.companyId = (r.data as Record<string, unknown>).id;
      return r;
    }),

    assertStep('Create 3 contacts', async (ctx) => {
      const ids: number[] = [];
      for (const name of ['Alice', 'Bob', 'Charlie']) {
        const r = await api(ctx, 'POST', '/api/v1/crm/contacts', { first_name: name, last_name: 'Test' });
        expect(r.status === 201, `Failed creating ${name}: ${r.status}`);
        ids.push((r.data as Record<string, unknown>).id as number);
      }
      ctx.state.contactIds = ids;
      return { status: 201, data: ids, latencyMs: 0 };
    }),

    assertStep('Link company to all 3 contacts', async (ctx) => {
      const ids = ctx.state.contactIds as number[];
      for (const id of ids) {
        const r = await api(ctx, 'POST', `/api/v1/crm/companies/${ctx.state.companyId}/link`, {
          targetDirectory: 'contacts', targetId: id,
        });
        expect(r.status === 201 || r.status === 200, `Link failed: ${r.status}`);
      }
      return { status: 201, data: 'linked 3 contacts', latencyMs: 0 };
    }),

    assertStep('List linked contacts — expect 3', async (ctx) => {
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.companyId}/linked/contacts`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as unknown[];
      expect(data.length === 3, `Expected 3 linked, got ${data.length}`);
      ctx.state.firstLinkId = (data[0] as Record<string, unknown>).linkId;
      return r;
    }),

    assertStep('Unlink first contact', async (ctx) => {
      const r = await api(ctx, 'DELETE',
        `/api/v1/crm/companies/${ctx.state.companyId}/linked/contacts/${ctx.state.firstLinkId}`);
      expect(r.status === 204, `Expected 204, got ${r.status}`);
      return r;
    }),

    assertStep('List linked — expect 2', async (ctx) => {
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.companyId}/linked/contacts`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as unknown[];
      expect(data.length === 2, `Expected 2 linked, got ${data.length}`);
      return r;
    }),

    assertStep('Soft-delete one contact, list linked — expect 1', async (ctx) => {
      const ids = ctx.state.contactIds as number[];
      await api(ctx, 'DELETE', `/api/v1/crm/contacts/${ids[1]}`);
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.companyId}/linked/contacts`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as unknown[];
      expect(data.length === 1, `Expected 1 linked after soft-delete, got ${data.length}`);
      return r;
    }),
  ],

  cleanup: async (ctx) => {
    if (ctx.state.companyId) await api(ctx, 'DELETE', `/api/v1/crm/companies/${ctx.state.companyId}`);
    for (const id of (ctx.state.contactIds as number[] ?? [])) {
      await api(ctx, 'DELETE', `/api/v1/crm/contacts/${id}`);
    }
  },
};
