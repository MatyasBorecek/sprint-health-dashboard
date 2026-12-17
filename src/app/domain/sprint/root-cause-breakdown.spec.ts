import { HealthCheckResult, SprintHealthReport } from '../model';
import { rootCauseBreakdown } from './root-cause-breakdown';

function reportWith(results: HealthCheckResult[]): SprintHealthReport {
  return { snapshotId: 's', sprintName: null, overall: 'ok', results };
}

function rootCauseResult(metrics: Record<string, number>): HealthCheckResult {
  return {
    checkId: 'bug-root-causes',
    title: 'Bug root causes',
    severity: 'ok',
    summary: '',
    findings: [],
    metrics,
  };
}

describe('rootCauseBreakdown', () => {
  it('lists the known causes in the order the check wrote them, then unknown and missing', () => {
    const result = rootCauseResult({
      spec: 2,
      task: 0,
      code: 3,
      env: 0,
      product: 1,
      unclear: 0,
      missing: 4,
      unknown: 1,
      bugs: 11,
    });
    expect(rootCauseBreakdown(reportWith([result]))).toEqual([
      { label: 'spec', value: 2 },
      { label: 'task', value: 0 },
      { label: 'code', value: 3 },
      { label: 'env', value: 0 },
      { label: 'product', value: 1 },
      { label: 'unclear', value: 0 },
      { label: 'unknown label', value: 1 },
      { label: 'no label', value: 4 },
    ]);
  });

  it('takes custom causes from the report, so the chart matches the stored result', () => {
    const result = rootCauseResult({ infra: 2, design: 1, missing: 0, unknown: 0, bugs: 3 });
    expect(rootCauseBreakdown(reportWith([result])).map((bar) => bar.label)).toEqual([
      'infra',
      'design',
      'unknown label',
      'no label',
    ]);
  });

  it('returns nothing when the sprint has no bugs', () => {
    const result = rootCauseResult({ spec: 0, missing: 0, unknown: 0, bugs: 0 });
    expect(rootCauseBreakdown(reportWith([result]))).toEqual([]);
  });

  it('returns nothing when the report has no root-cause result', () => {
    expect(rootCauseBreakdown(reportWith([]))).toEqual([]);
  });

  it('counts absent unknown and missing metrics as zero', () => {
    const result = rootCauseResult({ code: 2, bugs: 2 });
    expect(rootCauseBreakdown(reportWith([result]))).toEqual([
      { label: 'code', value: 2 },
      { label: 'unknown label', value: 0 },
      { label: 'no label', value: 0 },
    ]);
  });
});
