import { anIssue } from '../../../testing/issue.builder';
import { HealthFinding, ImportSnapshot, Severity, SprintHealthReport } from '../model';
import {
  EMPTY_ISSUE_FILTER,
  filterIssueRows,
  IssueFilter,
  issueRows,
  sameIssueFilter,
  sprintIssueRows,
} from './issue-filter';

function finding(
  issueKey: string,
  checkId = 'unestimated-stories',
  severity: Severity = 'warning',
): HealthFinding {
  return { checkId, issueKey, severity, message: `${issueKey} flagged by ${checkId}` };
}

const filter = (overrides: Partial<IssueFilter>): IssueFilter => ({
  ...EMPTY_ISSUE_FILTER,
  ...overrides,
});

describe('issueRows', () => {
  it('attaches each issue its findings and their worst severity, keeping issue order', () => {
    const a = anIssue();
    const b = anIssue();
    const rows = issueRows(
      [a, b],
      [finding(b.key, 'test-debt', 'warning'), finding(b.key, 'carry-over', 'critical')],
    );
    expect(rows.map((row) => row.issue)).toEqual([a, b]);
    expect(rows[0]).toMatchObject({ findings: [], severity: 'ok' });
    expect(rows[1].findings).toHaveLength(2);
    expect(rows[1].severity).toBe('critical');
  });

  it('ignores findings for issues that are not in the list', () => {
    const rows = issueRows([anIssue()], [finding('SHD-404')]);
    expect(rows[0].findings).toEqual([]);
  });

  it('returns no rows for no issues', () => {
    expect(issueRows([], [finding('SHD-1')])).toEqual([]);
  });
});

describe('sprintIssueRows', () => {
  it('narrows to the snapshot sprint and uses the findings of every check', () => {
    const inSprint = anIssue({ sprints: ['Sprint 42'] });
    const elsewhere = anIssue({ sprints: ['Sprint 41'] });
    const snapshot: ImportSnapshot = {
      id: 'snap-1',
      importedAt: '2026-12-02T10:00:00.000Z',
      fileName: 'export.json',
      format: 'jira-json',
      sprintName: 'Sprint 42',
      issues: [inSprint, elsewhere],
      warnings: [],
    };
    const report: SprintHealthReport = {
      snapshotId: 'snap-1',
      sprintName: 'Sprint 42',
      overall: 'warning',
      results: [
        {
          checkId: 'test-debt',
          title: 'Test debt',
          severity: 'warning',
          summary: '',
          findings: [finding(inSprint.key, 'test-debt')],
          metrics: {},
        },
        {
          checkId: 'carry-over',
          title: 'Carry-over',
          severity: 'critical',
          summary: '',
          findings: [finding(inSprint.key, 'carry-over', 'critical')],
          metrics: {},
        },
      ],
    };
    const rows = sprintIssueRows(snapshot, report);
    expect(rows.map((row) => row.issue.key)).toEqual([inSprint.key]);
    expect(rows[0].findings).toHaveLength(2);
    expect(rows[0].severity).toBe('critical');
  });
});

describe('filterIssueRows', () => {
  it('keeps every row for the empty filter', () => {
    const rows = issueRows([anIssue(), anIssue()], []);
    expect(filterIssueRows(rows, EMPTY_ISSUE_FILTER)).toEqual(rows);
  });

  it('matches text against key, summary and labels, case-insensitively and trimmed', () => {
    const byKey = anIssue({ key: 'SHD-321' });
    const bySummary = anIssue({ summary: 'Billing export' });
    const byLabel = anIssue({ labels: ['Payments'] });
    const other = anIssue({ summary: 'Login form' });
    const rows = issueRows([byKey, bySummary, byLabel, other], []);
    const keys = (text: string) =>
      filterIssueRows(rows, filter({ text })).map((row) => row.issue.key);
    expect(keys('shd-321')).toEqual([byKey.key]);
    expect(keys('  BILLING ')).toEqual([bySummary.key]);
    expect(keys('payments')).toEqual([byLabel.key]);
  });

  it('treats whitespace-only text as no text filter', () => {
    const rows = issueRows([anIssue(), anIssue()], []);
    expect(filterIssueRows(rows, filter({ text: '   ' }))).toHaveLength(2);
  });

  it('keeps only the selected issue type', () => {
    const bug = anIssue({ type: 'bug' });
    const story = anIssue({ type: 'story' });
    const rows = issueRows([bug, story], []);
    expect(filterIssueRows(rows, filter({ type: 'bug' })).map((row) => row.issue)).toEqual([bug]);
  });

  it('matches severity against the worst finding, "ok" meaning no findings', () => {
    const critical = anIssue();
    const warning = anIssue();
    const clean = anIssue();
    const rows = issueRows(
      [critical, warning, clean],
      [
        finding(critical.key, 'test-debt', 'warning'),
        finding(critical.key, 'carry-over', 'critical'),
        finding(warning.key, 'test-debt', 'warning'),
      ],
    );
    const keys = (severity: Severity) =>
      filterIssueRows(rows, filter({ severity })).map((row) => row.issue.key);
    expect(keys('critical')).toEqual([critical.key]);
    expect(keys('warning')).toEqual([warning.key]);
    expect(keys('ok')).toEqual([clean.key]);
  });

  it('keeps only issues hit by the selected check', () => {
    const hit = anIssue();
    const missed = anIssue();
    const rows = issueRows([hit, missed], [finding(hit.key, 'test-debt'), finding(missed.key)]);
    expect(filterIssueRows(rows, filter({ check: 'test-debt' })).map((row) => row.issue)).toEqual([
      hit,
    ]);
  });

  it('judges severity by the selected check only when both are set', () => {
    const issue = anIssue();
    const rows = issueRows(
      [issue],
      [finding(issue.key, 'test-debt', 'warning'), finding(issue.key, 'carry-over', 'critical')],
    );
    expect(filterIssueRows(rows, filter({ check: 'test-debt', severity: 'warning' }))).toHaveLength(
      1,
    );
    expect(filterIssueRows(rows, filter({ check: 'test-debt', severity: 'critical' }))).toEqual([]);
    expect(filterIssueRows(rows, filter({ check: 'test-debt', severity: 'ok' }))).toEqual([]);
  });

  it('combines all criteria with AND', () => {
    const match = anIssue({ type: 'bug', summary: 'Crash on save' });
    const wrongType = anIssue({ type: 'story', summary: 'Crash on load' });
    const rows = issueRows([match, wrongType], [finding(match.key), finding(wrongType.key)]);
    const result = filterIssueRows(
      rows,
      filter({ text: 'crash', type: 'bug', severity: 'warning', check: 'unestimated-stories' }),
    );
    expect(result.map((row) => row.issue)).toEqual([match]);
  });

  it('returns an empty list when nothing matches', () => {
    const rows = issueRows([anIssue({ summary: 'Alpha' })], []);
    expect(filterIssueRows(rows, filter({ text: 'zzz' }))).toEqual([]);
  });
});

describe('sameIssueFilter', () => {
  it('compares every field', () => {
    expect(sameIssueFilter(EMPTY_ISSUE_FILTER, { ...EMPTY_ISSUE_FILTER })).toBe(true);
    expect(sameIssueFilter(EMPTY_ISSUE_FILTER, filter({ text: 'a' }))).toBe(false);
    expect(sameIssueFilter(EMPTY_ISSUE_FILTER, filter({ type: 'bug' }))).toBe(false);
    expect(sameIssueFilter(EMPTY_ISSUE_FILTER, filter({ severity: 'ok' }))).toBe(false);
    expect(sameIssueFilter(EMPTY_ISSUE_FILTER, filter({ check: 'x' }))).toBe(false);
  });
});
