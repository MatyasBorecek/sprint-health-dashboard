import {
  HealthCheck,
  HealthCheckResult,
  HealthConfig,
  HealthContext,
  ImportSnapshot,
  SprintHealthReport,
} from '../model';
import { issuesInSprint } from '../sprint/issues-in-sprint';
import { HEALTH_CHECKS } from './health-checks';
import { worstSeverity } from './severity';

function runCheck(check: HealthCheck, ctx: HealthContext): HealthCheckResult {
  try {
    return check.evaluate(ctx);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      checkId: check.id,
      title: check.title,
      severity: 'critical',
      summary: `Check failed: ${message}`,
      findings: [],
      metrics: {},
    };
  }
}

export function buildHealthReport(
  snapshot: ImportSnapshot,
  config: HealthConfig,
  checks: readonly HealthCheck[] = HEALTH_CHECKS,
): SprintHealthReport {
  const ctx: HealthContext = {
    issues: issuesInSprint(snapshot.issues, snapshot.sprintName),
    sprintName: snapshot.sprintName,
    config,
  };
  const results = checks.map((check) => runCheck(check, ctx));
  return {
    snapshotId: snapshot.id,
    sprintName: snapshot.sprintName,
    overall: worstSeverity(results.map((result) => result.severity)),
    results,
  };
}
