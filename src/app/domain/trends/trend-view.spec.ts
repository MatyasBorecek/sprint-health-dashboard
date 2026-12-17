import { DEFAULT_HEALTH_CONFIG, HealthCheck } from '../model';
import { buildHealthReport } from '../health/build-health-report';
import { TrendPoint, TrendSeries } from './build-trends';
import {
  METRIC_LABELS,
  checkTitle,
  filterTrendRange,
  groupTrends,
  humanizeMetricKey,
  isTrendRangeValid,
  metricLabel,
  trendSnapshots,
} from './trend-view';

function point(snapshotId: string, day: number, value = day): TrendPoint {
  return {
    snapshotId,
    label: `Sprint ${snapshotId}`,
    importedAt: `2026-12-${String(day).padStart(2, '0')}T00:00:00.000Z`,
    value,
  };
}

function series(checkId: string, metric: string, points: readonly TrendPoint[]): TrendSeries {
  return { checkId, metric, points };
}

const A = point('a', 1);
const B = point('b', 2);
const C = point('c', 3);
const ALL = trendSnapshots([series('carry-over', 'total', [A, B, C])]);

describe('trendSnapshots', () => {
  it('lists each snapshot once, oldest first', () => {
    const snapshots = trendSnapshots([
      series('carry-over', 'total', [B, C]),
      series('test-debt', 'debt', [A, B, C]),
    ]);
    expect(snapshots.map((s) => s.snapshotId)).toEqual(['a', 'b', 'c']);
    expect(snapshots[0]).toEqual({
      snapshotId: 'a',
      label: 'Sprint a',
      importedAt: '2026-12-01T00:00:00.000Z',
    });
  });

  it('returns nothing for no series', () => {
    expect(trendSnapshots([])).toEqual([]);
  });

  it('keeps the series order for imports with the same timestamp', () => {
    const twin = { ...point('twin', 1), label: 'Twin' };
    const snapshots = trendSnapshots([series('carry-over', 'total', [twin, A, B])]);
    expect(snapshots.map((s) => s.snapshotId)).toEqual(['twin', 'a', 'b']);
  });
});

describe('isTrendRangeValid', () => {
  it('accepts an open range', () => {
    expect(isTrendRangeValid(ALL, { from: null, to: null })).toBe(true);
  });

  it('accepts from before to and from equal to to', () => {
    expect(isTrendRangeValid(ALL, { from: 'a', to: 'c' })).toBe(true);
    expect(isTrendRangeValid(ALL, { from: 'b', to: 'b' })).toBe(true);
  });

  it('rejects from after to', () => {
    expect(isTrendRangeValid(ALL, { from: 'c', to: 'a' })).toBe(false);
  });

  it('accepts any range when there are no snapshots', () => {
    expect(isTrendRangeValid([], { from: null, to: null })).toBe(true);
    expect(isTrendRangeValid([], { from: 'a', to: 'b' })).toBe(true);
  });

  it('treats an unknown snapshot id as an open end', () => {
    expect(isTrendRangeValid(ALL, { from: 'gone', to: 'a' })).toBe(true);
    expect(isTrendRangeValid(ALL, { from: 'c', to: 'gone' })).toBe(true);
  });
});

describe('filterTrendRange', () => {
  const all = [series('carry-over', 'total', [A, B, C])];

  it('returns nothing for no series', () => {
    expect(filterTrendRange([], { from: null, to: null })).toEqual([]);
    expect(filterTrendRange([], { from: 'a', to: 'b' })).toEqual([]);
  });

  it('keeps every point for an open range', () => {
    expect(filterTrendRange(all, { from: null, to: null })).toEqual(all);
  });

  it('keeps the points from..to inclusive', () => {
    const [only] = filterTrendRange(all, { from: 'b', to: 'c' });
    expect(only.points.map((p) => p.snapshotId)).toEqual(['b', 'c']);
  });

  it('keeps a single point when from equals to', () => {
    const [only] = filterTrendRange(all, { from: 'b', to: 'b' });
    expect(only.points.map((p) => p.snapshotId)).toEqual(['b']);
  });

  it('returns nothing for an invalid range', () => {
    expect(filterTrendRange(all, { from: 'c', to: 'a' })).toEqual([]);
  });

  it('drops a series that has no point in the range', () => {
    const newMetric = series('bug-root-causes', 'ui', [C]);
    const result = filterTrendRange([...all, newMetric], { from: 'a', to: 'b' });
    expect(result.map((s) => s.metric)).toEqual(['total']);
  });

  it('bounds by snapshot order even when a series misses older snapshots', () => {
    const partial = series('bug-root-causes', 'ui', [B, C]);
    const [only] = filterTrendRange([...all, partial], { from: 'a', to: 'b' }).filter(
      (s) => s.metric === 'ui',
    );
    expect(only.points.map((p) => p.snapshotId)).toEqual(['b']);
  });

  it('does not mutate its input', () => {
    filterTrendRange(all, { from: 'b', to: 'b' });
    expect(all[0].points).toHaveLength(3);
  });
});

describe('checkTitle', () => {
  it('takes the title from the health check registry', () => {
    expect(checkTitle('carry-over')).toBe('Carry-over');
    expect(checkTitle('unapproved-stories')).toBe('Unapproved stories');
  });

  it('falls back to the id for a check that is no longer registered', () => {
    expect(checkTitle('retired-check')).toBe('retired-check');
  });
});

describe('humanizeMetricKey', () => {
  it('splits camelCase, dashes and underscores into a sentence-case label', () => {
    expect(humanizeMetricKey('carriedOver')).toBe('Carried over');
    expect(humanizeMetricKey('missing_root-cause')).toBe('Missing root cause');
    expect(humanizeMetricKey('ui')).toBe('Ui');
  });

  it('keeps acronyms and digits readable', () => {
    expect(humanizeMetricKey('rootCauseURL')).toBe('Root cause url');
    expect(humanizeMetricKey('p1Bugs')).toBe('P1 bugs');
  });

  it('keeps an empty key empty', () => {
    expect(humanizeMetricKey('')).toBe('');
  });
});

describe('metricLabel', () => {
  it('uses a curated label for known metric keys', () => {
    expect(metricLabel('carry-over', 'carriedOver')).toBe('Carried-over issues');
    expect(metricLabel('test-debt', 'debt')).toBe('Done stories without tests');
    expect(metricLabel('bug-root-causes', 'missing')).toBe('Bugs without root cause');
  });

  it('labels a configured bug root cause as a root cause', () => {
    expect(metricLabel('bug-root-causes', 'spec')).toBe('Root cause: Spec');
  });

  it('has a curated label for every fixed metric key the registered checks emit', () => {
    const config = { ...DEFAULT_HEALTH_CONFIG, rootCause: { labelPrefix: 'rc:', knownCauses: [] } };
    const report = buildHealthReport(
      {
        id: 's',
        importedAt: '2026-12-01T00:00:00.000Z',
        fileName: 'export.json',
        format: 'jira-json',
        sprintName: null,
        issues: [],
        warnings: [],
      },
      config,
    );
    const keys = report.results.flatMap((r) =>
      Object.keys(r.metrics).map((m) => `${r.checkId}/${m}`),
    );
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => METRIC_LABELS[key] === undefined)).toEqual([]);
  });

  it('humanizes a metric key it does not know', () => {
    expect(metricLabel('retired-check', 'oldCount')).toBe('Old count');
  });
});

describe('groupTrends', () => {
  const fakeCheck = (id: string, title: string): HealthCheck => ({
    id,
    title,
    description: '',
    evaluate: () => {
      throw new Error('not used');
    },
  });
  const checks = [fakeCheck('first', 'First check'), fakeCheck('second', 'Second check')];

  it('groups series by check in registry order with titles and metric labels', () => {
    const groups = groupTrends(
      [series('second', 'b', [A]), series('first', 'aCount', [A]), series('second', 'c', [A])],
      checks,
    );
    expect(groups.map((g) => g.title)).toEqual(['First check', 'Second check']);
    expect(groups[1].charts.map((c) => c.metric)).toEqual(['b', 'c']);
    expect(groups[0].charts[0]).toMatchObject({
      key: 'first/aCount',
      label: 'A count',
      series: { checkId: 'first', metric: 'aCount' },
    });
  });

  it('puts unregistered checks last, titled by their id', () => {
    const groups = groupTrends([series('legacy', 'x', [A]), series('second', 'b', [A])], checks);
    expect(groups.map((g) => [g.checkId, g.title])).toEqual([
      ['second', 'Second check'],
      ['legacy', 'legacy'],
    ]);
  });

  it('skips series without points', () => {
    expect(groupTrends([series('first', 'a', [])], checks)).toEqual([]);
  });

  it('uses the app registry by default', () => {
    const [group] = groupTrends([series('test-debt', 'debt', [A])]);
    expect(group.title).toBe('Test debt');
    expect(group.charts[0].label).toBe('Done stories without tests');
  });
});
