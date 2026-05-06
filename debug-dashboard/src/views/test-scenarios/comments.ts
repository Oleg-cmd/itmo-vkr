import { type TestScenario, api, expect, assertStep } from './types';

export const commentsScenario: TestScenario = {
  name: 'Comments CRUD + Auth',
  group: 'Comments',
  steps: [
    assertStep('Create company for comments', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies', { name: 'Comment Test Corp' });
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      ctx.state.companyId = (r.data as Record<string, unknown>).id;
      return r;
    }),

    assertStep('Add comment as user-a', async (ctx) => {
      const r = await api(ctx, 'POST', `/api/v1/crm/companies/${ctx.state.companyId}/comments`,
        { content: 'Comment from A' }, 'user-a');
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      ctx.state.commentAId = (r.data as Record<string, unknown>).id;
      return r;
    }),

    assertStep('Add comment as user-b', async (ctx) => {
      const r = await api(ctx, 'POST', `/api/v1/crm/companies/${ctx.state.companyId}/comments`,
        { content: 'Comment from B' }, 'user-b');
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      ctx.state.commentBId = (r.data as Record<string, unknown>).id;
      return r;
    }),

    assertStep('Add comment as user-c', async (ctx) => {
      const r = await api(ctx, 'POST', `/api/v1/crm/companies/${ctx.state.companyId}/comments`,
        { content: 'Comment from C' }, 'user-c');
      expect(r.status === 201, `Expected 201, got ${r.status}`);
      return r;
    }),

    assertStep('List comments — expect 3', async (ctx) => {
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.companyId}/comments`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as unknown[];
      expect(data.length === 3, `Expected 3 comments, got ${data.length}`);
      return r;
    }),

    assertStep('Update own comment (user-a)', async (ctx) => {
      const r = await api(ctx, 'PUT',
        `/api/v1/crm/companies/${ctx.state.companyId}/comments/${ctx.state.commentAId}`,
        { content: 'Updated by A' }, 'user-a');
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      return r;
    }),

    assertStep('Update someone else\'s comment — expect 403', async (ctx) => {
      const r = await api(ctx, 'PUT',
        `/api/v1/crm/companies/${ctx.state.companyId}/comments/${ctx.state.commentBId}`,
        { content: 'Hacked by A' }, 'user-a');
      expect(r.status === 403, `Expected 403, got ${r.status}`);
      return r;
    }),

    assertStep('Delete own comment (user-a)', async (ctx) => {
      const r = await api(ctx, 'DELETE',
        `/api/v1/crm/companies/${ctx.state.companyId}/comments/${ctx.state.commentAId}`,
        undefined, 'user-a');
      expect(r.status === 204, `Expected 204, got ${r.status}`);
      return r;
    }),

    assertStep('List comments — expect 2', async (ctx) => {
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.companyId}/comments`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as unknown[];
      expect(data.length === 2, `Expected 2 comments, got ${data.length}`);
      return r;
    }),
  ],

  cleanup: async (ctx) => {
    if (ctx.state.companyId) await api(ctx, 'DELETE', `/api/v1/crm/companies/${ctx.state.companyId}`);
  },
};
