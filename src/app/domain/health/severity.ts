import { Severity } from '../model';

const ORDER: readonly Severity[] = ['ok', 'warning', 'critical'];

export function worstSeverity(severities: readonly Severity[]): Severity {
  return severities.reduce<Severity>(
    (worst, current) => (ORDER.indexOf(current) > ORDER.indexOf(worst) ? current : worst),
    'ok',
  );
}

export interface CountThresholds {
  /** Critical when count is at least this many. */
  readonly criticalCount: number;
  /** Critical when count / total is strictly above this ratio (0..1). */
  readonly criticalRatio: number;
}

/** 0 → ok; otherwise warning, escalating to critical by absolute count or share of the total. */
export function severityByCount(
  count: number,
  total: number,
  thresholds: CountThresholds,
): Severity {
  if (count === 0) {
    return 'ok';
  }
  const overRatio = total > 0 && count / total > thresholds.criticalRatio;
  return count >= thresholds.criticalCount || overRatio ? 'critical' : 'warning';
}
