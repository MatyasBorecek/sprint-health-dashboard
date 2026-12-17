import { HealthCheck, HealthFinding } from '../../model';
import { isCarryOver } from '../../sprint/issues-in-sprint';
import { CountThresholds, severityByCount } from '../severity';

const CHECK_ID = 'carry-over';
/** Any carry-over warns; critical above 25 % of issues or from 5 issues. */
const THRESHOLDS: CountThresholds = { criticalCount: 5, criticalRatio: 0.25 };

export const carryOverCheck: HealthCheck = {
  id: CHECK_ID,
  title: 'Carry-over',
  description: 'Issues that were already in an earlier sprint.',
  evaluate({ issues, sprintName }) {
    const candidates = issues.filter((issue) => issue.type !== 'subtask');
    if (sprintName === null) {
      return {
        checkId: CHECK_ID,
        title: 'Carry-over',
        severity: 'ok',
        summary: 'Carry-over needs a sprint to be selected',
        findings: [],
        metrics: { carriedOver: 0, total: candidates.length },
      };
    }
    const carried = candidates.filter((issue) => isCarryOver(issue, sprintName));
    const severity = severityByCount(carried.length, candidates.length, THRESHOLDS);
    const findings: HealthFinding[] = carried.map((issue) => ({
      checkId: CHECK_ID,
      issueKey: issue.key,
      severity,
      message: `${issue.key} was already in ${issue.sprints.slice(0, issue.sprints.indexOf(sprintName)).join(', ')}`,
    }));
    return {
      checkId: CHECK_ID,
      title: 'Carry-over',
      severity,
      summary: `${carried.length} of ${candidates.length} issues were carried over`,
      findings,
      metrics: { carriedOver: carried.length, total: candidates.length },
    };
  },
};
