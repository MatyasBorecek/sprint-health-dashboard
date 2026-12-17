import { HealthCheck, HealthConfig, HealthFinding, Issue } from '../../model';
import { CountThresholds, severityByCount } from '../severity';

const CHECK_ID = 'test-debt';
const THRESHOLDS: CountThresholds = { criticalCount: 3, criticalRatio: 0.2 };

/** Invalid pattern → null, so callers treat it as "never matches". */
function compilePattern(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, 'i');
  } catch {
    return null;
  }
}

function hasDebtLabel(issue: Issue, debtLabels: readonly string[]): boolean {
  const debt = debtLabels.map((label) => label.toLowerCase());
  return issue.labels.some((label) => debt.includes(label.toLowerCase()));
}

function hasTestSubtask(story: Issue, issues: readonly Issue[], pattern: RegExp | null): boolean {
  if (pattern === null) {
    return false;
  }
  return issues.some((issue) => issue.parentKey === story.key && pattern.test(issue.summary));
}

function debtReason(
  story: Issue,
  issues: readonly Issue[],
  config: HealthConfig['testDebt'],
  pattern: RegExp | null,
): string | null {
  if (hasDebtLabel(story, config.debtLabels)) {
    return 'is labelled as test debt';
  }
  return hasTestSubtask(story, issues, pattern) ? null : 'is done without a test sub-task';
}

export const testDebtCheck: HealthCheck = {
  id: CHECK_ID,
  title: 'Test debt',
  description: 'Done stories that carry a debt label or have no test sub-task.',
  evaluate({ issues, config }) {
    const done = issues.filter(
      (issue) => issue.type === 'story' && issue.statusCategory === 'done',
    );
    const pattern = compilePattern(config.testDebt.testSubtaskPattern);
    const withReason = done.map((story) => ({
      story,
      reason: debtReason(story, issues, config.testDebt, pattern),
    }));
    const debt = withReason.filter(({ reason }) => reason !== null);
    const severity = severityByCount(debt.length, done.length, THRESHOLDS);
    const findings: HealthFinding[] = debt.map(({ story, reason }) => ({
      checkId: CHECK_ID,
      issueKey: story.key,
      severity,
      message: `${story.key} ${reason}`,
    }));
    return {
      checkId: CHECK_ID,
      title: 'Test debt',
      severity,
      summary: `${debt.length} of ${done.length} done stories have test debt`,
      findings,
      metrics: { debt: debt.length, doneStories: done.length },
    };
  },
};
