import { HealthCheck, HealthConfig, HealthFinding, Issue, Severity } from '../../model';

const CHECK_ID = 'bug-root-causes';
/** Critical when strictly more than this share of bugs has no root-cause label. */
const CRITICAL_MISSING_RATIO = 0.5;

export type RootCause =
  | { readonly kind: 'known'; readonly cause: string }
  | { readonly kind: 'unknown'; readonly raw: string }
  | { readonly kind: 'missing' };

/** Classifies an issue by its first label starting with config.rootCause.labelPrefix (case-insensitive). */
export function rootCauseOf(issue: Issue, config: HealthConfig): RootCause {
  const prefix = config.rootCause.labelPrefix.toLowerCase();
  const known = config.rootCause.knownCauses.map((cause) => cause.toLowerCase());
  for (const label of issue.labels) {
    const lowered = label.toLowerCase();
    if (!lowered.startsWith(prefix)) {
      continue;
    }
    const raw = lowered.slice(prefix.length).trim();
    if (raw === '') {
      continue;
    }
    return known.includes(raw) ? { kind: 'known', cause: raw } : { kind: 'unknown', raw };
  }
  return { kind: 'missing' };
}

function severityOf(missingDone: number, missing: number, bugs: number): Severity {
  if (bugs > 0 && missing / bugs > CRITICAL_MISSING_RATIO) {
    return 'critical';
  }
  return missingDone > 0 ? 'warning' : 'ok';
}

export const bugRootCausesCheck: HealthCheck = {
  id: CHECK_ID,
  title: 'Bug root causes',
  description: 'Bugs in the sprint grouped by root-cause label.',
  evaluate({ issues, config }) {
    const bugs = issues.filter((issue) => issue.type === 'bug');
    const classified = bugs.map((bug) => ({ bug, cause: rootCauseOf(bug, config) }));
    const missing = classified.filter(({ cause }) => cause.kind === 'missing');
    const unknown = classified.filter(({ cause }) => cause.kind === 'unknown');
    const missingDone = missing.filter(({ bug }) => bug.statusCategory === 'done').length;
    const severity = severityOf(missingDone, missing.length, bugs.length);

    const metrics: Record<string, number> = {};
    for (const known of config.rootCause.knownCauses) {
      const key = known.toLowerCase();
      metrics[key] = classified.filter(
        ({ cause }) => cause.kind === 'known' && cause.cause === key,
      ).length;
    }
    metrics['missing'] = missing.length;
    metrics['unknown'] = unknown.length;
    metrics['bugs'] = bugs.length;

    const findings: HealthFinding[] = [
      ...missing.map(({ bug }) => ({
        checkId: CHECK_ID,
        issueKey: bug.key,
        severity: bug.statusCategory === 'done' ? severity : ('warning' as const),
        message: `${bug.key} has no root-cause label`,
      })),
      ...unknown.map(({ bug, cause }) => ({
        checkId: CHECK_ID,
        issueKey: bug.key,
        severity: 'warning' as const,
        message: `${bug.key} has an unknown root cause "${cause.kind === 'unknown' ? cause.raw : ''}"`,
      })),
    ];
    return {
      checkId: CHECK_ID,
      title: 'Bug root causes',
      severity,
      summary:
        bugs.length === 0
          ? 'No bugs in the sprint'
          : `${missing.length} of ${bugs.length} bugs have no root cause`,
      findings,
      metrics,
    };
  },
};
