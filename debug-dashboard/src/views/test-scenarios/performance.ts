import { type TestScenario, api, expect, assertStep } from './types';

export const performanceScenario: TestScenario = {
  name: 'Performance & Scale',
  group: 'Performance',
  steps: [
    assertStep('Warmup — prime pool and PG caches', async (ctx) => {
      // 3 warmup requests to stabilize connection pool and PG query plan cache
      await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=1');
      await api(ctx, 'GET', '/api/v1/catalog/directories');
      const r = await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=1');
      return r;
    }),

    assertStep('Bulk create 100 companies', async (ctx) => {
      const latencies: number[] = [];
      const ids: number[] = [];
      for (let i = 0; i < 100; i++) {
        const r = await api(ctx, 'POST', '/api/v1/crm/companies', { name: `PerfTest Company ${i}` });
        expect(r.status === 201, `Failed at company ${i}: ${r.status}`);
        latencies.push(r.latencyMs);
        ids.push((r.data as Record<string, unknown>).id as number);
      }
      ctx.state.companyIds = ids;
      ctx.state.createLatencies = latencies;
      const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      return { status: 201, data: { count: 100, avgMs: Math.round(avg), maxMs: Math.max(...latencies) }, latencyMs: Math.round(avg) };
    }),

    assertStep('List all 100 — response time (p95 < 500ms)', async (ctx) => {
      // Run 3 times, take p95
      const runs: number[] = [];
      for (let i = 0; i < 3; i++) {
        const r = await api(ctx, 'GET', '/api/v1/crm/companies?page=1&limit=100&sort=id&order=asc');
        expect(r.status === 200, `Expected 200, got ${r.status}`);
        runs.push(r.latencyMs);
        if (i === 0) {
          const raw = r.raw as { pagination: { total: number } };
          expect(raw.pagination.total >= 100, `Expected >= 100 total, got ${raw.pagination.total}`);
        }
      }
      const sorted = runs.sort((a, b) => a - b);
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!;
      expect(p95 < 500, `List p95 latency ${p95}ms exceeds 500ms NFR`);
      return { status: 200, data: { runs: sorted, p95 }, latencyMs: p95 };
    }),

    assertStep('Create junction + 50 contacts + link all', async (ctx) => {
      await api(ctx, 'POST', '/api/v1/catalog/relations', { type: 'junction', directoryA: 'companies', directoryB: 'contacts' });
      const mainId = (ctx.state.companyIds as number[])[0]!;
      const contactIds: number[] = [];
      const linkLatencies: number[] = [];

      for (let i = 0; i < 50; i++) {
        const cr = await api(ctx, 'POST', '/api/v1/crm/contacts', { first_name: `Perf${i}`, last_name: 'Test' });
        expect(cr.status === 201, `Failed creating contact ${i}`);
        contactIds.push((cr.data as Record<string, unknown>).id as number);

        const lr = await api(ctx, 'POST', `/api/v1/crm/companies/${mainId}/link`, {
          targetDirectory: 'contacts', targetId: contactIds[i],
        });
        linkLatencies.push(lr.latencyMs);
      }
      ctx.state.contactIds = contactIds;
      ctx.state.mainCompanyId = mainId;
      const avg = linkLatencies.reduce((a, b) => a + b, 0) / linkLatencies.length;
      return { status: 200, data: { linkedCount: 50, avgLinkMs: Math.round(avg) }, latencyMs: Math.round(avg) };
    }),

    assertStep('List 50 linked records — response time', async (ctx) => {
      // Pass limit=100 to get all 50 in one page
      const r = await api(ctx, 'GET', `/api/v1/crm/companies/${ctx.state.mainCompanyId}/linked/contacts?limit=100`);
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      const data = r.data as unknown[];
      expect(data.length === 50, `Expected 50 linked, got ${data.length}`);
      expect(r.latencyMs < 500, `Linked list latency ${r.latencyMs}ms exceeds 500ms NFR`);
      return r;
    }),

    assertStep('Complex filter query on 100 records', async (ctx) => {
      const r = await api(ctx, 'POST', '/api/v1/crm/companies/query', {
        filter: {
          logicOperator: 'OR',
          conditions: [
            { field: 'name', operator: 'contains', value: 'Company 1' },
            { field: 'name', operator: 'contains', value: 'Company 5' },
            { field: 'name', operator: 'startsWith', value: 'PerfTest Company 9' },
          ],
        },
        page: 1, limit: 100, sort: 'name', order: 'asc',
      });
      expect(r.status === 200, `Expected 200, got ${r.status}`);
      expect(r.latencyMs < 500, `Query latency ${r.latencyMs}ms exceeds 500ms NFR`);
      return r;
    }),

    assertStep('Performance summary', async (ctx) => {
      const latencies = ctx.state.createLatencies as number[];
      const sorted = [...latencies].sort((a, b) => a - b);
      const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
      const p95 = sorted[Math.floor(sorted.length * 0.95)]!;
      const max = sorted[sorted.length - 1]!;

      return {
        status: 200,
        data: {
          createRequests: sorted.length,
          avgLatencyMs: Math.round(avg),
          p95LatencyMs: p95,
          maxLatencyMs: max,
          p95Under500ms: p95 < 500,
        },
        latencyMs: 0,
      };
    }),
  ],

  cleanup: async (ctx) => {
    // Batch cleanup — delete contacts first (FK), then companies
    for (const id of (ctx.state.contactIds as number[] ?? [])) {
      await api(ctx, 'DELETE', `/api/v1/crm/contacts/${id}`);
    }
    for (const id of (ctx.state.companyIds as number[] ?? [])) {
      await api(ctx, 'DELETE', `/api/v1/crm/companies/${id}`);
    }
  },
};
