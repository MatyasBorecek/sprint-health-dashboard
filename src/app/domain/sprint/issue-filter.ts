import { worstSeverity } from '../health/severity';
import {
  HealthFinding,
  ImportSnapshot,
  Issue,
  IssueType,
  Severity,
  SprintHealthReport,
} from '../model';
import { issuesInSprint } from './issues-in-sprint';

/** Every issue type, in the order filter pickers list them. */
export const ISSUE_TYPES: readonly IssueType[] = [
  'story',
  'bug',
  'task',
  'subtask',
  'epic',
  'other',
];

/** Every severity, worst first. */
export const SEVERITIES: readonly Severity[] = ['critical', 'warning', 'ok'];

/**
 * Criteria of the sprint issue list, shared by the sprint table and the ticket prev/next navigation.
 * `''` means "any". All set criteria must match (AND).
 */
export interface IssueFilter {
  /** Matched against key, summary and labels, case-insensitively, after trimming. */
  readonly text: string;
  readonly type: IssueType | '';
  /** Worst severity of the issue's findings (of `check` only, when set); `'ok'` = no findings. */
  readonly severity: Severity | '';
  /** Health check id: only issues with at least one finding of this check. */
  readonly check: string;
}

export const EMPTY_ISSUE_FILTER: IssueFilter = { text: '', type: '', severity: '', check: '' };

/** One issue with the health findings that hit it. */
export interface IssueRow {
  readonly issue: Issue;
  readonly findings: readonly HealthFinding[];
  /** Worst severity of `findings`; `'ok'` when there are none. */
  readonly severity: Severity;
}

/** Pairs each issue (order kept) with its findings. Findings of issues not in the list are ignored. */
export function issueRows(
  issues: readonly Issue[],
  findings: readonly HealthFinding[],
): IssueRow[] {
  const byKey = new Map<string, HealthFinding[]>();
  for (const finding of findings) {
    const list = byKey.get(finding.issueKey);
    if (list) {
      list.push(finding);
    } else {
      byKey.set(finding.issueKey, [finding]);
    }
  }
  return issues.map((issue) => {
    const own = byKey.get(issue.key) ?? [];
    return { issue, findings: own, severity: worstSeverity(own.map((f) => f.severity)) };
  });
}

/** Rows of the snapshot's sprint (see `issuesInSprint`) with the findings of every check in the report. */
export function sprintIssueRows(snapshot: ImportSnapshot, report: SprintHealthReport): IssueRow[] {
  return issueRows(
    issuesInSprint(snapshot.issues, snapshot.sprintName),
    report.results.flatMap((result) => result.findings),
  );
}

function matchesText(issue: Issue, text: string): boolean {
  return (
    issue.key.toLowerCase().includes(text) ||
    issue.summary.toLowerCase().includes(text) ||
    issue.labels.some((label) => label.toLowerCase().includes(text))
  );
}

/**
 * Keeps the rows matching every set criterion of `filter`, in their original order. With a check set,
 * severity applies to that check's findings only, and a row needs at least one of them — so
 * `check` + `severity: 'ok'` matches nothing.
 */
export function filterIssueRows(rows: readonly IssueRow[], filter: IssueFilter): IssueRow[] {
  const text = filter.text.trim().toLowerCase();
  return rows.filter((row) => {
    if (text && !matchesText(row.issue, text)) {
      return false;
    }
    if (filter.type && row.issue.type !== filter.type) {
      return false;
    }
    const relevant = filter.check
      ? row.findings.filter((finding) => finding.checkId === filter.check)
      : row.findings;
    if (filter.check && relevant.length === 0) {
      return false;
    }
    return !filter.severity || worstSeverity(relevant.map((f) => f.severity)) === filter.severity;
  });
}

export function sameIssueFilter(a: IssueFilter, b: IssueFilter): boolean {
  return a.text === b.text && a.type === b.type && a.severity === b.severity && a.check === b.check;
}
