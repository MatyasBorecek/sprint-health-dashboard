import { SprintHealthReport } from '../model';

/** Same id as `bugRootCausesCheck`; its metric keys are the stored contract read here. */
const ROOT_CAUSE_CHECK_ID = 'bug-root-causes';
/** Metric keys of that check that are not a known cause. */
const NON_CAUSE_KEYS: ReadonlySet<string> = new Set(['bugs', 'missing', 'unknown']);

export interface RootCauseCount {
  readonly label: string;
  readonly value: number;
}

/**
 * Bug counts per root cause for the sprint overview chart: the known causes as the check stored them
 * (config order at import time), then "unknown label" and "no label". Read from the report alone, so
 * the chart always matches the stored result even if the config changed since. Empty when the sprint
 * has no bugs or the check did not run.
 */
export function rootCauseBreakdown(report: SprintHealthReport): RootCauseCount[] {
  const metrics = report.results.find((result) => result.checkId === ROOT_CAUSE_CHECK_ID)?.metrics;
  if (!metrics || !metrics['bugs']) {
    return [];
  }
  return [
    ...Object.entries(metrics)
      .filter(([key]) => !NON_CAUSE_KEYS.has(key))
      .map(([label, value]) => ({ label, value })),
    { label: 'unknown label', value: metrics['unknown'] ?? 0 },
    { label: 'no label', value: metrics['missing'] ?? 0 },
  ];
}
