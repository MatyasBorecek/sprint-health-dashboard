import { HealthCheck, HealthConfig, ImportSnapshot } from '../model';
import { buildHealthReport } from '../health/build-health-report';
import { HEALTH_CHECKS } from '../health/health-checks';

export interface TrendPoint {
  readonly snapshotId: string;
  /** sprintName ?? fileName */
  readonly label: string;
  readonly importedAt: string;
  readonly value: number;
}

export interface TrendSeries {
  readonly checkId: string;
  readonly metric: string;
  /** Sorted by importedAt ascending. */
  readonly points: readonly TrendPoint[];
}

function byImportedAt(a: ImportSnapshot, b: ImportSnapshot): number {
  return Date.parse(a.importedAt) - Date.parse(b.importedAt);
}

export function buildTrends(
  snapshots: readonly ImportSnapshot[],
  config: HealthConfig,
  checks: readonly HealthCheck[] = HEALTH_CHECKS,
): TrendSeries[] {
  const series = new Map<string, { checkId: string; metric: string; points: TrendPoint[] }>();
  for (const snapshot of [...snapshots].sort(byImportedAt)) {
    const report = buildHealthReport(snapshot, config, checks);
    for (const result of report.results) {
      for (const [metric, value] of Object.entries(result.metrics)) {
        const id = `${result.checkId}\u0000${metric}`;
        const entry = series.get(id) ?? { checkId: result.checkId, metric, points: [] };
        entry.points.push({
          snapshotId: snapshot.id,
          label: snapshot.sprintName ?? snapshot.fileName,
          importedAt: snapshot.importedAt,
          value,
        });
        series.set(id, entry);
      }
    }
  }
  return [...series.values()];
}
