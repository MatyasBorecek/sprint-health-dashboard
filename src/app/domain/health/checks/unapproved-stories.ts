import { HealthCheck, HealthConfig, HealthFinding, Issue } from '../../model';
import { CountThresholds, severityByCount } from '../severity';

const CHECK_ID = 'unapproved-stories';
const THRESHOLDS: CountThresholds = { criticalCount: 3, criticalRatio: 0.2 };

function lower(values: readonly string[]): string[] {
  return values.map((value) => value.toLowerCase());
}

export function isUnapproved(issue: Issue, approval: HealthConfig['approval']): boolean {
  if (approval.mode === 'status') {
    return lower(approval.unapprovedStatuses).includes(issue.status.toLowerCase());
  }
  const approved = lower(approval.approvedLabels);
  return !lower(issue.labels).some((label) => approved.includes(label));
}

export const unapprovedStoriesCheck: HealthCheck = {
  id: CHECK_ID,
  title: 'Unapproved stories',
  description: 'Stories in the sprint that have not been approved yet.',
  evaluate({ issues, config }) {
    const stories = issues.filter((issue) => issue.type === 'story');
    const unapproved = stories.filter((story) => isUnapproved(story, config.approval));
    const severity = severityByCount(unapproved.length, stories.length, THRESHOLDS);
    const findings: HealthFinding[] = unapproved.map((story) => ({
      checkId: CHECK_ID,
      issueKey: story.key,
      severity,
      message:
        config.approval.mode === 'status'
          ? `${story.key} is not approved (status "${story.status}")`
          : `${story.key} is not approved (no approval label)`,
    }));
    return {
      checkId: CHECK_ID,
      title: 'Unapproved stories',
      severity,
      summary: `${unapproved.length} of ${stories.length} stories are not approved`,
      findings,
      metrics: { unapproved: unapproved.length, stories: stories.length },
    };
  },
};
