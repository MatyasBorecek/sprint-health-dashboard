import { anIssue } from '../../../testing/issue.builder';
import { DEFAULT_HEALTH_CONFIG, HealthCheck, ImportSnapshot } from '../model';
import { buildHealthReport } from './build-health-report';
import { HEALTH_CHECKS, findCheck } from './health-checks';

export function aSnapshot(overrides: Partial<ImportSnapshot> = {}): ImportSnapshot {
  return {
    id: 'snap-1',
    importedAt: '2026-12-01T10:00:00.000Z',
    fileName: 'export.json',
    format: 'jira-json',
    sprintName: 'Sprint 42',
    issues: [],
    warnings: [],
    ...overrides,
  };
}

const fixed = (id: string, severity: 'ok' | 'warning' | 'critical'): HealthCheck => ({
  id,
  title: id,
  description: id,
  evaluate: () => ({ checkId: id, title: id, severity, summary: id, findings: [], metrics: {} }),
});

describe('buildHealthReport', () => {
  it('runs all registered checks in order', () => {
    const report = buildHealthReport(aSnapshot(), DEFAULT_HEALTH_CONFIG);
    expect(report.results.map((r) => r.checkId)).toEqual(HEALTH_CHECKS.map((c) => c.id));
    expect(report.snapshotId).toBe('snap-1');
    expect(report.sprintName).toBe('Sprint 42');
    expect(report.overall).toBe('ok');
  });

  it('uses the worst severity as overall', () => {
    const report = buildHealthReport(aSnapshot(), DEFAULT_HEALTH_CONFIG, [
      fixed('a', 'ok'),
      fixed('b', 'warning'),
    ]);
    expect(report.overall).toBe('warning');
    const critical = buildHealthReport(aSnapshot(), DEFAULT_HEALTH_CONFIG, [
      fixed('a', 'critical'),
      fixed('b', 'warning'),
    ]);
    expect(critical.overall).toBe('critical');
  });

  it('turns a throwing check into a critical result', () => {
    const boom: HealthCheck = {
      id: 'boom',
      title: 'Boom',
      description: '',
      evaluate: () => {
        throw new Error('kaput');
      },
    };
    const report = buildHealthReport(aSnapshot(), DEFAULT_HEALTH_CONFIG, [boom, fixed('b', 'ok')]);
    expect(report.results).toHaveLength(2);
    expect(report.results[0]).toMatchObject({ checkId: 'boom', severity: 'critical' });
    expect(report.results[0].summary).toContain('kaput');
    expect(report.overall).toBe('critical');
  });

  it('reports a thrown non-Error value as the failure reason', () => {
    const boom: HealthCheck = {
      id: 'boom',
      title: 'Boom',
      description: '',
      evaluate: () => {
        throw 'no config slice';
      },
    };
    const report = buildHealthReport(aSnapshot(), DEFAULT_HEALTH_CONFIG, [boom]);
    expect(report.results[0].summary).toBe('Check failed: no config slice');
  });

  it('narrows issues to the sprint, sub-tasks included', () => {
    const story = anIssue({ sprints: ['Sprint 42'], status: 'Draft' });
    const sub = anIssue({ type: 'subtask', sprints: [], parentKey: story.key });
    const other = anIssue({ sprints: ['Sprint 41'], status: 'Draft' });
    let seen: readonly string[] = [];
    const spy: HealthCheck = {
      ...fixed('spy', 'ok'),
      evaluate: (ctx) => {
        seen = ctx.issues.map((i) => i.key);
        return fixed('spy', 'ok').evaluate(ctx);
      },
    };
    buildHealthReport(aSnapshot({ issues: [story, sub, other] }), DEFAULT_HEALTH_CONFIG, [spy]);
    expect(seen).toEqual([story.key, sub.key]);
  });
});

describe('findCheck', () => {
  it('finds by id', () => {
    expect(findCheck('test-debt')?.id).toBe('test-debt');
    expect(findCheck('nope')).toBeUndefined();
  });
});
