import { useState, useCallback, useRef } from 'react';
import { allScenarios } from './test-scenarios';
import { runScenario } from './test-scenarios/runner';
import type { ScenarioResult, ScenarioStatus, TestContext } from './test-scenarios/types';

interface Props { cloudId: string }

// Aggregated stats across N iterations
interface AggregatedStep {
  scenario: string;
  step: string;
  runs: number;
  passed: number;
  failed: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
  p95Ms: number;
  latencies: number[];
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil(sorted.length * p / 100) - 1;
  return sorted[Math.max(0, idx)]!;
}

function buildAggregated(history: ScenarioResult[][]): AggregatedStep[] {
  const map = new Map<string, AggregatedStep>();

  for (const iteration of history) {
    for (const result of iteration) {
      for (const step of result.stepResults) {
        if (step.stepStatus === 'skipped') continue;
        const key = `${result.scenario.name}|||${step.name}`;
        let agg = map.get(key);
        if (!agg) {
          agg = {
            scenario: result.scenario.name,
            step: step.name,
            runs: 0, passed: 0, failed: 0,
            avgMs: 0, minMs: Infinity, maxMs: 0, p95Ms: 0,
            latencies: [],
          };
          map.set(key, agg);
        }
        agg.runs++;
        if (step.stepStatus === 'passed') agg.passed++;
        else agg.failed++;
        if (step.latencyMs > 0) agg.latencies.push(step.latencyMs);
      }
    }
  }

  for (const agg of map.values()) {
    if (agg.latencies.length > 0) {
      const sorted = [...agg.latencies].sort((a, b) => a - b);
      agg.avgMs = Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length);
      agg.minMs = sorted[0]!;
      agg.maxMs = sorted[sorted.length - 1]!;
      agg.p95Ms = percentile(sorted, 95);
    }
  }

  return [...map.values()];
}

function exportCsv(aggregated: AggregatedStep[], iterations: number): void {
  const header = 'Scenario,Step,Iterations,Passed,Failed,Pass Rate %,Avg ms,Min ms,Max ms,P95 ms';
  const rows = aggregated.map((a) =>
    [a.scenario, a.step, a.runs, a.passed, a.failed,
     a.runs > 0 ? Math.round(a.passed / a.runs * 100) : 0,
     a.avgMs, a.minMs === Infinity ? '' : a.minMs, a.maxMs, a.p95Ms,
    ].join(','),
  );

  const ts = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  const csv = `${header}\n${rows.join('\n')}\n\nGenerated: ${new Date().toISOString()}\nIterations: ${iterations}\nTenant: results from debug dashboard test runner\n`;

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `test-report-${ts}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function TestRunner({ cloudId }: Props) {
  const [results, setResults] = useState<Map<string, ScenarioResult>>(new Map());
  const [running, setRunning] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [runAllActive, setRunAllActive] = useState(false);
  const [iterations, setIterations] = useState(1);
  const [currentIteration, setCurrentIteration] = useState(0);
  const [history, setHistory] = useState<ScenarioResult[][]>([]);
  const [aggregated, setAggregated] = useState<AggregatedStep[]>([]);
  const [showAggregated, setShowAggregated] = useState(false);
  const abortRef = useRef(false);

  const runOne = useCallback(async (scenarioName: string): Promise<ScenarioResult | null> => {
    const scenario = allScenarios.find((s) => s.name === scenarioName);
    if (!scenario) return null;

    setRunning((prev) => new Set(prev).add(scenarioName));
    const ctx: TestContext = { cloudId, state: {} };

    const result = await runScenario(scenario, ctx, (stepIndex, stepResult) => {
      setResults((prev) => {
        const current = prev.get(scenarioName);
        if (!current) return prev;
        const next = new Map(prev);
        const updated = { ...current, stepResults: [...current.stepResults] };
        updated.stepResults[stepIndex] = stepResult;
        next.set(scenarioName, updated);
        return next;
      });
    });

    setResults((prev) => new Map(prev).set(scenarioName, result));
    setRunning((prev) => { const n = new Set(prev); n.delete(scenarioName); return n; });
    return result;
  }, [cloudId]);

  const runAll = useCallback(async () => {
    abortRef.current = false;
    setRunAllActive(true);
    setShowAggregated(false);
    const allHistory: ScenarioResult[][] = [];

    for (let iter = 0; iter < iterations; iter++) {
      if (abortRef.current) break;
      setCurrentIteration(iter + 1);
      setResults(new Map());

      // Initialize pending
      for (const scenario of allScenarios) {
        setResults((prev) => new Map(prev).set(scenario.name, {
          scenario,
          status: 'pending',
          stepResults: scenario.steps.map((s) => ({
            name: s.name, stepStatus: 'pending' as ScenarioStatus,
            passed: false, httpStatus: 0, latencyMs: 0,
          })),
          totalMs: 0,
        }));
      }

      const iterResults: ScenarioResult[] = [];
      for (const scenario of allScenarios) {
        if (abortRef.current) break;
        setSelected(scenario.name);
        const result = await runOne(scenario.name);
        if (result) iterResults.push(result);
      }
      allHistory.push(iterResults);
    }

    setHistory(allHistory);
    const agg = buildAggregated(allHistory);
    setAggregated(agg);
    setShowAggregated(iterations > 1);
    setRunAllActive(false);
    setCurrentIteration(0);
  }, [runOne, iterations]);

  const stopRun = useCallback(() => { abortRef.current = true; }, []);

  const selectedResult = selected === '__aggregated' ? null : (selected ? results.get(selected) : null);

  // Summary stats from latest iteration
  const passed = [...results.values()].filter((r) => r.status === 'passed').length;
  const failed = [...results.values()].filter((r) => r.status === 'failed').length;
  const allLatencies = [...results.values()].flatMap((r) =>
    r.stepResults.filter((s) => s.latencyMs > 0).map((s) => s.latencyMs));
  const avgLatency = allLatencies.length ? Math.round(allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length) : 0;

  return (
    <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 80px)' }}>
      {/* Left panel */}
      <div style={{ width: 300, overflowY: 'auto', flexShrink: 0 }}>
        <h2>Test Runner</h2>

        {/* Iteration controls */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
          <label style={{ color: '#a0a0c0', fontSize: 12, whiteSpace: 'nowrap' }}>Iterations:</label>
          <input
            type="number"
            min={1}
            max={100}
            value={iterations}
            onChange={(e) => setIterations(Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
            disabled={runAllActive}
            style={{
              width: 60, padding: '4px 6px', background: '#0f3460', color: '#e0e0e0',
              border: '1px solid #533483', borderRadius: 4, fontSize: 13, textAlign: 'center',
            }}
          />
          {runAllActive && currentIteration > 0 && (
            <span style={{ color: '#4fc3f7', fontSize: 12 }}>
              {currentIteration}/{iterations}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            onClick={() => void runAll()}
            disabled={runAllActive}
            className="run-all-btn"
            style={{ flex: 1 }}
          >
            {runAllActive ? `Running ${currentIteration}/${iterations}...` : iterations > 1 ? `Run All ×${iterations}` : 'Run All'}
          </button>
          {runAllActive && (
            <button onClick={stopRun} className="run-all-btn" style={{ flex: 0, background: '#e57373', padding: '8px 12px' }}>
              Stop
            </button>
          )}
        </div>

        {/* Export + Aggregated toggle */}
        {history.length > 0 && !runAllActive && (
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <button
              onClick={() => exportCsv(aggregated, history.length)}
              style={{
                flex: 1, padding: '6px 8px', background: '#0f3460', color: '#e0e0e0',
                border: '1px solid #533483', borderRadius: 4, cursor: 'pointer', fontSize: 12,
              }}
            >
              Export CSV
            </button>
            {history.length > 1 && (
              <button
                onClick={() => { setShowAggregated(!showAggregated); setSelected(showAggregated ? null : '__aggregated'); }}
                style={{
                  flex: 1, padding: '6px 8px',
                  background: showAggregated ? '#e94560' : '#0f3460',
                  color: '#e0e0e0',
                  border: '1px solid #533483', borderRadius: 4, cursor: 'pointer', fontSize: 12,
                }}
              >
                {showAggregated ? 'Show Latest' : 'Show Averages'}
              </button>
            )}
          </div>
        )}

        {/* Summary */}
        {results.size > 0 && (
          <div className="test-summary">
            <span className="status-2xx">{passed} passed</span>
            {' / '}
            <span className="status-5xx">{failed} failed</span>
            {' / '}
            <span style={{ color: '#a0a0c0' }}>{allScenarios.length} total</span>
            {avgLatency > 0 && <span style={{ color: '#666', marginLeft: 8 }}>avg {avgLatency}ms</span>}
            {history.length > 1 && <span style={{ color: '#533483', marginLeft: 8 }}>({history.length} runs)</span>}
          </div>
        )}

        {/* Scenario list */}
        <div style={{ marginTop: 12 }}>
          {allScenarios.map((s) => {
            const r = results.get(s.name);
            const isRunning = running.has(s.name);
            return (
              <div
                key={s.name}
                onClick={() => { setSelected(s.name); setShowAggregated(false); }}
                className={`scenario-item ${selected === s.name && !showAggregated ? 'selected' : ''}`}
              >
                <StatusIcon status={isRunning ? 'running' : r?.status ?? 'pending'} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: selected === s.name ? 600 : 400 }}>{s.name}</div>
                  <div style={{ fontSize: 11, color: '#666' }}>{s.group} &middot; {s.steps.length} steps</div>
                </div>
                {r && r.totalMs > 0 && <span style={{ fontSize: 11, color: '#666' }}>{r.totalMs}ms</span>}
                {!runAllActive && (
                  <button
                    onClick={(e) => { e.stopPropagation(); void runOne(s.name); }}
                    disabled={isRunning}
                    className="run-one-btn"
                  >{isRunning ? '...' : '\u25B6'}</button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right panel */}
      <div style={{ flex: 1, overflowY: 'auto', minWidth: 0 }}>
        {showAggregated ? (
          <AggregatedView aggregated={aggregated} iterations={history.length} />
        ) : !selectedResult ? (
          <div className="empty">Select a scenario or click "Run All"</div>
        ) : (
          <StepDetailView result={selectedResult} />
        )}
      </div>
    </div>
  );
}

function StepDetailView({ result }: { result: ScenarioResult }) {
  return (
    <div>
      <h2>{result.scenario.name}</h2>
      {result.stepResults.map((step, i) => (
        <div key={i} className={`step-row step-${step.stepStatus}`}>
          <StatusIcon status={step.stepStatus} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 500 }}>{step.name}</div>
            {step.message && (
              <div style={{ fontSize: 12, color: step.stepStatus === 'failed' ? '#e57373' : '#a0a0c0', marginTop: 2 }}>
                {step.message}
              </div>
            )}
            {step.responseBody != null && step.stepStatus !== 'skipped' && (
              <pre className="step-response">
                {typeof step.responseBody === 'string' ? step.responseBody : JSON.stringify(step.responseBody, null, 2)}
              </pre>
            )}
          </div>
          {step.latencyMs > 0 && (
            <span style={{ fontSize: 12, color: step.latencyMs > 500 ? '#e57373' : '#666', minWidth: 50, textAlign: 'right' }}>
              {step.latencyMs}ms
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function AggregatedView({ aggregated, iterations }: { aggregated: AggregatedStep[]; iterations: number }) {
  // Group by scenario
  const groups = new Map<string, AggregatedStep[]>();
  for (const a of aggregated) {
    const list = groups.get(a.scenario) ?? [];
    list.push(a);
    groups.set(a.scenario, list);
  }

  const globalAvg = aggregated.length > 0
    ? Math.round(aggregated.filter((a) => a.avgMs > 0).reduce((sum, a) => sum + a.avgMs, 0) / aggregated.filter((a) => a.avgMs > 0).length)
    : 0;

  const globalP95 = aggregated.length > 0
    ? Math.max(...aggregated.map((a) => a.p95Ms))
    : 0;

  return (
    <div>
      <h2>Aggregated Results ({iterations} iterations)</h2>
      <div style={{ display: 'flex', gap: 24, marginBottom: 16, fontSize: 14 }}>
        <div><span style={{ color: '#a0a0c0' }}>Global avg:</span> <strong>{globalAvg}ms</strong></div>
        <div><span style={{ color: '#a0a0c0' }}>Global P95:</span> <strong style={{ color: globalP95 > 500 ? '#e57373' : '#81c784' }}>{globalP95}ms</strong></div>
        <div><span style={{ color: '#a0a0c0' }}>Total ops:</span> <strong>{aggregated.reduce((s, a) => s + a.runs, 0)}</strong></div>
      </div>

      {[...groups.entries()].map(([scenario, steps]) => (
        <div key={scenario} style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 14, color: '#e94560', marginBottom: 8 }}>{scenario}</h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Step</th>
                  <th>Runs</th>
                  <th>Pass%</th>
                  <th>Avg ms</th>
                  <th>Min ms</th>
                  <th>Max ms</th>
                  <th>P95 ms</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((a) => {
                  const passRate = a.runs > 0 ? Math.round(a.passed / a.runs * 100) : 0;
                  return (
                    <tr key={a.step}>
                      <td>{a.step}</td>
                      <td>{a.runs}</td>
                      <td style={{ color: passRate === 100 ? '#81c784' : '#e57373' }}>{passRate}%</td>
                      <td style={{ color: a.avgMs > 500 ? '#e57373' : '#e0e0e0' }}>{a.avgMs || '-'}</td>
                      <td>{a.minMs === Infinity ? '-' : a.minMs}</td>
                      <td style={{ color: a.maxMs > 500 ? '#e57373' : '#e0e0e0' }}>{a.maxMs || '-'}</td>
                      <td style={{ color: a.p95Ms > 500 ? '#e57373' : '#e0e0e0', fontWeight: 600 }}>{a.p95Ms || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

function StatusIcon({ status }: { status: ScenarioStatus }) {
  const icons: Record<ScenarioStatus, { char: string; color: string }> = {
    pending: { char: '\u25CB', color: '#666' },
    running: { char: '\u25CE', color: '#4fc3f7' },
    passed: { char: '\u2714', color: '#81c784' },
    failed: { char: '\u2718', color: '#e57373' },
    skipped: { char: '\u2013', color: '#666' },
  };
  const { char, color } = icons[status];
  return <span style={{ color, fontSize: 16, minWidth: 20, textAlign: 'center' }}>{char}</span>;
}
