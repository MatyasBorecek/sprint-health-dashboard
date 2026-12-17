import { anIssue } from '../../../../testing/issue.builder';
import { DEFAULT_HEALTH_CONFIG, HealthConfig } from '../../model';
import { bugRootCausesCheck, rootCauseOf } from './bug-root-causes';
import { ctxOf } from './check-test-helpers';

const bug = (labels: string[], done = false) =>
  anIssue({
    type: 'bug',
    labels,
    statusCategory: done ? 'done' : 'in-progress',
  });

describe('rootCauseOf', () => {
  it('classifies known, unknown and missing', () => {
    expect(rootCauseOf(bug(['root-cause:Spec']), DEFAULT_HEALTH_CONFIG)).toEqual({
      kind: 'known',
      cause: 'spec',
    });
    expect(rootCauseOf(bug(['root-cause:weather']), DEFAULT_HEALTH_CONFIG)).toEqual({
      kind: 'unknown',
      raw: 'weather',
    });
    expect(rootCauseOf(bug(['x']), DEFAULT_HEALTH_CONFIG)).toEqual({ kind: 'missing' });
    expect(rootCauseOf(bug(['root-cause:']), DEFAULT_HEALTH_CONFIG)).toEqual({ kind: 'missing' });
  });
});

describe('bug-root-causes', () => {
  it('is ok when all bugs are classified', () => {
    const r = bugRootCausesCheck.evaluate(
      ctxOf([bug(['root-cause:spec']), bug(['root-cause:code'])]),
    );
    expect(r.severity).toBe('ok');
    expect(r.metrics).toMatchObject({ spec: 1, code: 1, task: 0, missing: 0, unknown: 0, bugs: 2 });
  });

  it('is ok with no bugs', () => {
    const r = bugRootCausesCheck.evaluate(ctxOf([anIssue()]));
    expect(r.severity).toBe('ok');
    expect(r.metrics['bugs']).toBe(0);
  });

  it('stays ok when only open bugs miss a cause (<= 50 percent)', () => {
    const issues = [bug([]), bug(['root-cause:spec']), bug(['root-cause:spec'])];
    expect(bugRootCausesCheck.evaluate(ctxOf(issues)).severity).toBe('ok');
  });

  it('warns when a done bug misses a cause', () => {
    const issues = [bug([], true), bug(['root-cause:spec']), bug(['root-cause:spec'])];
    expect(bugRootCausesCheck.evaluate(ctxOf(issues)).severity).toBe('warning');
  });

  it('is critical above 50 percent missing but not at exactly 50', () => {
    expect(bugRootCausesCheck.evaluate(ctxOf([bug([]), bug(['root-cause:spec'])])).severity).toBe(
      'ok',
    );
    expect(
      bugRootCausesCheck.evaluate(ctxOf([bug([]), bug([]), bug(['root-cause:spec'])])).severity,
    ).toBe('critical');
  });

  it('reports findings for missing and unknown', () => {
    const m = bug([]);
    const u = bug(['root-cause:weather']);
    const r = bugRootCausesCheck.evaluate(ctxOf([m, u, bug(['root-cause:env'])]));
    expect(r.findings.map((f) => f.issueKey)).toEqual([m.key, u.key]);
    expect(r.findings[1].message).toContain('weather');
    expect(r.metrics).toMatchObject({ missing: 1, unknown: 1, env: 1, bugs: 3 });
  });

  it('honours a custom prefix', () => {
    const config: HealthConfig = {
      ...DEFAULT_HEALTH_CONFIG,
      rootCause: { labelPrefix: 'rc-', knownCauses: ['spec'] },
    };
    const r = bugRootCausesCheck.evaluate(
      ctxOf([bug(['rc-spec']), bug(['root-cause:spec'])], config),
    );
    expect(r.metrics).toEqual({ spec: 1, missing: 1, unknown: 0, bugs: 2 });
  });
});
