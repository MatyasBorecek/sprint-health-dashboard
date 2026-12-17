import { anIssue } from '../../../../testing/issue.builder';
import { DEFAULT_HEALTH_CONFIG, HealthConfig, Issue } from '../../model';
import { ctxOf } from './check-test-helpers';
import { testDebtCheck } from './test-debt';

const done = (overrides: Partial<Issue> = {}) =>
  anIssue({ statusCategory: 'done', status: 'Done', ...overrides });
const testSub = (parent: Issue, summary = 'Write test cases') =>
  anIssue({ type: 'subtask', parentKey: parent.key, summary, statusCategory: 'done' });

function withTested(count: number): Issue[] {
  return Array.from({ length: count }).flatMap(() => {
    const s = done();
    return [s, testSub(s)];
  });
}

describe('test-debt', () => {
  it('is ok when every done story has a test sub-task', () => {
    const r = testDebtCheck.evaluate(ctxOf(withTested(3)));
    expect(r.severity).toBe('ok');
    expect(r.metrics).toEqual({ debt: 0, doneStories: 3 });
  });

  it('counts a done story without test sub-task and ignores open stories', () => {
    const lonely = done();
    const open = anIssue();
    const r = testDebtCheck.evaluate(ctxOf([lonely, open, ...withTested(9)]));
    expect(r.severity).toBe('warning');
    expect(r.metrics).toEqual({ debt: 1, doneStories: 10 });
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0].issueKey).toBe(lonely.key);
    expect(r.findings[0].message).toContain('without a test sub-task');
  });

  it('counts sub-tasks matched case-insensitively', () => {
    const s = done();
    const r = testDebtCheck.evaluate(ctxOf([s, testSub(s, 'QA verification')]));
    expect(r.metrics['debt']).toBe(0);
  });

  it('does not accept a sub-task of another story', () => {
    const a = done();
    const b = done();
    const r = testDebtCheck.evaluate(ctxOf([a, b, testSub(b)]));
    expect(r.findings.map((f) => f.issueKey)).toEqual([a.key]);
  });

  it('flags debt labels even with a test sub-task', () => {
    const s = done({ labels: ['Test-Debt'] });
    const r = testDebtCheck.evaluate(ctxOf([s, testSub(s), ...withTested(9)]));
    expect(r.metrics['debt']).toBe(1);
    expect(r.findings[0].message).toContain('labelled');
  });

  it('is critical at 3 debts or above 20 percent', () => {
    const three = [done(), done(), done(), ...withTested(30)];
    expect(testDebtCheck.evaluate(ctxOf(three)).severity).toBe('critical');
    expect(testDebtCheck.evaluate(ctxOf([done(), ...withTested(1)])).severity).toBe('critical');
  });

  it('treats an invalid pattern as never matching without throwing', () => {
    const config: HealthConfig = {
      ...DEFAULT_HEALTH_CONFIG,
      testDebt: { debtLabels: [], testSubtaskPattern: '([' },
    };
    const s = done();
    const r = testDebtCheck.evaluate(ctxOf([s, testSub(s)], config));
    expect(r.metrics['debt']).toBe(1);
  });

  it('honours a custom pattern', () => {
    const config: HealthConfig = {
      ...DEFAULT_HEALTH_CONFIG,
      testDebt: { debtLabels: [], testSubtaskPattern: '^verify' },
    };
    const s = done();
    expect(
      testDebtCheck.evaluate(ctxOf([s, testSub(s, 'Verify it')], config)).metrics['debt'],
    ).toBe(0);
    expect(
      testDebtCheck.evaluate(ctxOf([s, testSub(s, 'Write docs')], config)).metrics['debt'],
    ).toBe(1);
  });
});
