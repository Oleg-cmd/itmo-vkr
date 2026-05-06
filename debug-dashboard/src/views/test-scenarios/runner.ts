import type { TestScenario, TestContext, ScenarioResult, ScenarioStatus, StepResultWithMeta } from './types';

export async function runScenario(
  scenario: TestScenario,
  ctx: TestContext,
  onStepComplete?: (stepIndex: number, result: StepResultWithMeta) => void,
): Promise<ScenarioResult> {
  const stepResults: StepResultWithMeta[] = [];
  const start = Date.now();
  let failed = false;

  for (let i = 0; i < scenario.steps.length; i++) {
    const s = scenario.steps[i]!;

    if (failed) {
      const entry: StepResultWithMeta = {
        name: s.name, stepStatus: 'skipped', passed: false, httpStatus: 0,
        latencyMs: 0, message: 'Skipped (previous step failed)',
      };
      stepResults.push(entry);
      onStepComplete?.(i, entry);
      continue;
    }

    try {
      const result = await s.run(ctx);
      const entry: StepResultWithMeta = {
        ...result, name: s.name,
        stepStatus: result.passed ? 'passed' : 'failed',
      };
      stepResults.push(entry);
      onStepComplete?.(i, entry);
      if (!result.passed) failed = true;
    } catch (e) {
      const entry: StepResultWithMeta = {
        name: s.name, stepStatus: 'failed', passed: false, httpStatus: 0,
        latencyMs: 0, message: e instanceof Error ? e.message : String(e),
      };
      stepResults.push(entry);
      onStepComplete?.(i, entry);
      failed = true;
    }
  }

  if (scenario.cleanup) {
    try { await scenario.cleanup(ctx); } catch { /* best effort */ }
  }

  const overallStatus: ScenarioStatus = failed ? 'failed' : 'passed';
  return { scenario, status: overallStatus, stepResults, totalMs: Date.now() - start };
}
