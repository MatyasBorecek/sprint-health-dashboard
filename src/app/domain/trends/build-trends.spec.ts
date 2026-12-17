import { anIssue } from '../../../testing/issue.builder';
import { DEFAULT_HEALTH_CONFIG, ImportSnapshot } from '../model';
import { buildTrends } from './build-trends';
import { unapprovedStoriesCheck } from '../health/checks/unapproved-stories';

function snap(id: string, importedAt: string, sprintName: string | null, drafts: number) {
  const issues = Array.from({ length: drafts }, () => anIssue({ status: 'Draft', sprints: ['S'] }));
  const snapshot: ImportSnapshot = {
    id,
    importedAt,
    fileName: `${id}.json`,
    format: 'jira-json',
    sprintName,
    issues,
    warnings: [],
  };
  return snapshot;
}

describe('buildTrends', () => {
  it('sorts points by importedAt ascending and labels them', () => {
    const late = snap('late', '2026-12-10T00:00:00.000Z', 'S', 3);
    const early = snap('early', '2026-12-01T00:00:00.000Z', null, 1);
    const series = buildTrends([late, early], DEFAULT_HEALTH_CONFIG, [unapprovedStoriesCheck]);
    const unapproved = series.find((s) => s.metric === 'unapproved');
    expect(unapproved?.checkId).toBe('unapproved-stories');
    expect(unapproved?.points.map((p) => p.snapshotId)).toEqual(['early', 'late']);
    expect(unapproved?.points.map((p) => p.label)).toEqual(['early.json', 'S']);
    expect(unapproved?.points.map((p) => p.value)).toEqual([1, 3]);
    expect(unapproved?.points[0].importedAt).toBe('2026-12-01T00:00:00.000Z');
  });

  it('creates one series per check metric', () => {
    const series = buildTrends(
      [snap('a', '2026-12-01T00:00:00.000Z', 'S', 1)],
      DEFAULT_HEALTH_CONFIG,
    );
    expect(series.some((s) => s.checkId === 'bug-root-causes' && s.metric === 'missing')).toBe(
      true,
    );
    expect(series.every((s) => s.points.length === 1)).toBe(true);
  });

  it('returns nothing for no snapshots', () => {
    expect(buildTrends([], DEFAULT_HEALTH_CONFIG)).toEqual([]);
  });
});
