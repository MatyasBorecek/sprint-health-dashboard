import { HealthCheck, HealthFinding } from '../../model';
import { CountThresholds, severityByCount } from '../severity';

const CHECK_ID = 'unestimated-stories';
const THRESHOLDS: CountThresholds = { criticalCount: 3, criticalRatio: 0.3 };

export const unestimatedStoriesCheck: HealthCheck = {
  id: CHECK_ID,
  title: 'Unestimated stories',
  description: 'Stories without story points.',
  evaluate({ issues }) {
    const stories = issues.filter((issue) => issue.type === 'story');
    const unestimated = stories.filter((story) => story.storyPoints === null);
    const severity = severityByCount(unestimated.length, stories.length, THRESHOLDS);
    const findings: HealthFinding[] = unestimated.map((story) => ({
      checkId: CHECK_ID,
      issueKey: story.key,
      severity,
      message: `${story.key} has no story points`,
    }));
    return {
      checkId: CHECK_ID,
      title: 'Unestimated stories',
      severity,
      summary: `${unestimated.length} of ${stories.length} stories are not estimated`,
      findings,
      metrics: { unestimated: unestimated.length, stories: stories.length },
    };
  },
};
