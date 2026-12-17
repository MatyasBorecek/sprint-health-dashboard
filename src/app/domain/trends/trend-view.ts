import { HealthCheck } from '../model';
import { HEALTH_CHECKS } from '../health/health-checks';
import { TrendSeries } from './build-trends';

/** One import as the trends screen knows it (no issues loaded). */
export interface TrendSnapshot {
  readonly snapshotId: string;
  readonly label: string;
  readonly importedAt: string;
}

/** Snapshot ids bounding the range, inclusive. `null` = open end (earliest / latest). */
export interface TrendRange {
  readonly from: string | null;
  readonly to: string | null;
}

export interface TrendChart {
  /** `checkId/metric`, unique on the page. */
  readonly key: string;
  readonly metric: string;
  /** Human-readable metric label. */
  readonly label: string;
  readonly series: TrendSeries;
}

export interface TrendGroup {
  readonly checkId: string;
  readonly title: string;
  readonly charts: readonly TrendChart[];
}

/** Labels for the fixed metric keys of the registered checks. Keys are `checkId/metric`; a spec checks every key a registered check emits is here. */
export const METRIC_LABELS: Readonly<Record<string, string>> = {
  'unapproved-stories/unapproved': 'Unapproved stories',
  'unapproved-stories/stories': 'Stories',
  'bug-root-causes/missing': 'Bugs without root cause',
  'bug-root-causes/unknown': 'Bugs with unknown root cause',
  'bug-root-causes/bugs': 'Bugs',
  'test-debt/debt': 'Done stories without tests',
  'test-debt/doneStories': 'Done stories',
  'carry-over/carriedOver': 'Carried-over issues',
  'carry-over/total': 'Issues in sprint',
  'unestimated-stories/unestimated': 'Unestimated stories',
  'unestimated-stories/stories': 'Stories',
};

/** Checks whose other metric keys come from config; the prefix says what they count. */
const DYNAMIC_METRIC_PREFIX: Readonly<Record<string, string>> = {
  'bug-root-causes': 'Root cause: ',
};

/** Every snapshot that appears in any series, once, oldest first. */
export function trendSnapshots(series: readonly TrendSeries[]): TrendSnapshot[] {
  const byId = new Map<string, TrendSnapshot>();
  for (const s of series) {
    for (const { snapshotId, label, importedAt } of s.points) {
      if (!byId.has(snapshotId)) {
        byId.set(snapshotId, { snapshotId, label, importedAt });
      }
    }
  }
  return [...byId.values()].sort((a, b) => Date.parse(a.importedAt) - Date.parse(b.importedAt));
}

/** Index bounds of the range in `snapshots`; an unknown id counts as an open end. */
function rangeBounds(
  snapshots: readonly TrendSnapshot[],
  range: TrendRange,
): { readonly from: number; readonly to: number } {
  const indexOf = (id: string | null) =>
    id === null ? -1 : snapshots.findIndex((s) => s.snapshotId === id);
  const from = indexOf(range.from);
  const to = indexOf(range.to);
  return { from: from < 0 ? 0 : from, to: to < 0 ? snapshots.length - 1 : to };
}

/** True unless `from` is a later import than `to`. */
export function isTrendRangeValid(snapshots: readonly TrendSnapshot[], range: TrendRange): boolean {
  const { from, to } = rangeBounds(snapshots, range);
  return from <= to || snapshots.length === 0;
}

/** Points of the imports in the range (inclusive); series left empty are dropped. Invalid range → []. */
export function filterTrendRange(series: readonly TrendSeries[], range: TrendRange): TrendSeries[] {
  const snapshots = trendSnapshots(series);
  if (!isTrendRangeValid(snapshots, range)) {
    return [];
  }
  const { from, to } = rangeBounds(snapshots, range);
  const inRange = new Set(snapshots.slice(from, to + 1).map((s) => s.snapshotId));
  return series
    .map((s) => ({ ...s, points: s.points.filter((p) => inRange.has(p.snapshotId)) }))
    .filter((s) => s.points.length > 0);
}

/** The check's title from the registry, or its id for a check that is no longer registered. */
export function checkTitle(
  checkId: string,
  checks: readonly HealthCheck[] = HEALTH_CHECKS,
): string {
  return checks.find((check) => check.id === checkId)?.title ?? checkId;
}

/** `carriedOver` / `missing_root-cause` → `Carried over` / `Missing root cause`. */
export function humanizeMetricKey(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_-]+/)
    .filter((word) => word.length > 0)
    .join(' ')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Human-readable label for a metric key of a check. */
export function metricLabel(checkId: string, metric: string): string {
  const curated = METRIC_LABELS[`${checkId}/${metric}`];
  if (curated !== undefined) {
    return curated;
  }
  return (DYNAMIC_METRIC_PREFIX[checkId] ?? '') + humanizeMetricKey(metric);
}

/**
 * Series grouped per check, in registry (display) order, with titles and metric labels.
 * Checks missing from the registry come last, in the order they first appear.
 */
export function groupTrends(
  series: readonly TrendSeries[],
  checks: readonly HealthCheck[] = HEALTH_CHECKS,
): TrendGroup[] {
  const byCheck = new Map<string, TrendChart[]>();
  for (const s of series) {
    if (s.points.length === 0) {
      continue;
    }
    const charts = byCheck.get(s.checkId) ?? [];
    charts.push({
      key: `${s.checkId}/${s.metric}`,
      metric: s.metric,
      label: metricLabel(s.checkId, s.metric),
      series: s,
    });
    byCheck.set(s.checkId, charts);
  }
  const rank = (checkId: string) => {
    const index = checks.findIndex((check) => check.id === checkId);
    return index < 0 ? checks.length : index;
  };
  return [...byCheck]
    .map(([checkId, charts]) => ({ checkId, title: checkTitle(checkId, checks), charts }))
    .sort((a, b) => rank(a.checkId) - rank(b.checkId));
}
