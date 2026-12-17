import { anIssue } from '../../../../testing/issue.builder';
import { carryOverCheck } from './carry-over';
import { ctxOf } from './check-test-helpers';
import { DEFAULT_HEALTH_CONFIG } from '../../model';

const fresh = () => anIssue({ sprints: ['S2'] });
const carried = () => anIssue({ sprints: ['S1', 'S2'] });
const ctx = (issues: ReturnType<typeof anIssue>[]) => ctxOf(issues, DEFAULT_HEALTH_CONFIG, 'S2');

describe('carry-over', () => {
  it('is ok without carried issues', () => {
    const r = carryOverCheck.evaluate(ctx([fresh(), fresh()]));
    expect(r.severity).toBe('ok');
    expect(r.metrics).toEqual({ carriedOver: 0, total: 2 });
  });

  it('warns for a small share', () => {
    const r = carryOverCheck.evaluate(ctx([carried(), ...Array.from({ length: 9 }, fresh)]));
    expect(r.severity).toBe('warning');
    expect(r.summary).toBe('1 of 10 issues were carried over');
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0].message).toContain('S1');
  });

  it('is critical above 25 percent', () => {
    expect(carryOverCheck.evaluate(ctx([carried(), fresh(), fresh()])).severity).toBe('critical');
    expect(
      carryOverCheck.evaluate(ctx([carried(), ...Array.from({ length: 3 }, fresh)])).severity,
    ).toBe('warning');
  });

  it('is critical from 5 carried issues', () => {
    const issues = [...Array.from({ length: 5 }, carried), ...Array.from({ length: 50 }, fresh)];
    expect(carryOverCheck.evaluate(ctx(issues)).severity).toBe('critical');
  });

  it('ignores sub-tasks', () => {
    const sub = anIssue({ type: 'subtask', sprints: ['S1', 'S2'] });
    expect(carryOverCheck.evaluate(ctx([sub, fresh()])).metrics).toEqual({
      carriedOver: 0,
      total: 1,
    });
  });

  it('is ok and explains itself without a sprint', () => {
    const r = carryOverCheck.evaluate(ctxOf([carried()], DEFAULT_HEALTH_CONFIG, null));
    expect(r.severity).toBe('ok');
    expect(r.summary).toContain('needs a sprint');
  });
});
