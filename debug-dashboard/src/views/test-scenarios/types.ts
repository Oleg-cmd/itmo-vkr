export interface TestContext {
  cloudId: string;
  state: Record<string, unknown>;
}

export interface StepResult {
  passed: boolean;
  httpStatus: number;
  latencyMs: number;
  message?: string;
  responseBody?: unknown;
}

export interface TestStep {
  name: string;
  run: (ctx: TestContext) => Promise<StepResult>;
}

export interface TestScenario {
  name: string;
  group: string;
  steps: TestStep[];
  cleanup?: (ctx: TestContext) => Promise<void>;
}

export type ScenarioStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped';

export interface StepResultWithMeta extends StepResult {
  name: string;
  stepStatus: ScenarioStatus;
}

export interface ScenarioResult {
  scenario: TestScenario;
  status: ScenarioStatus;
  stepResults: StepResultWithMeta[];
  totalMs: number;
}

// API call helper used by all scenarios
export async function api(
  ctx: TestContext,
  method: string,
  path: string,
  body?: unknown,
  accountId = 'debug-user',
): Promise<{ status: number; data: unknown; latencyMs: number; raw: unknown }> {
  const start = Date.now();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-cloud-id': ctx.cloudId,
    'x-account-id': accountId,
  };

  const opts: RequestInit = { method, headers };
  if (body && ['POST', 'PUT'].includes(method)) {
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(path, opts);
  const latencyMs = Date.now() - start;
  let raw: unknown = null;
  try { raw = await res.json(); } catch { /* empty response */ }

  const data = (raw as Record<string, unknown>)?.data ?? raw;
  return { status: res.status, data, latencyMs, raw };
}

// Assertion helpers
export function expect(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

export function step(name: string, fn: (ctx: TestContext) => Promise<StepResult>): TestStep {
  return { name, run: fn };
}

export function assertStep(
  name: string,
  fn: (ctx: TestContext) => Promise<{ status: number; data: unknown; latencyMs: number }>,
): TestStep {
  return {
    name,
    run: async (ctx) => {
      try {
        const result = await fn(ctx);
        return { passed: true, httpStatus: result.status, latencyMs: result.latencyMs, responseBody: result.data };
      } catch (e) {
        return { passed: false, httpStatus: 0, latencyMs: 0, message: String(e) };
      }
    },
  };
}
