import { IssueType, StatusCategory } from '../domain/model';

export function mapIssueType(rawType: string, subtaskFlag = false): IssueType {
  if (subtaskFlag) {
    return 'subtask';
  }
  switch (rawType.trim().toLowerCase()) {
    case 'story':
      return 'story';
    case 'bug':
      return 'bug';
    case 'task':
      return 'task';
    case 'sub-task':
    case 'subtask':
      return 'subtask';
    case 'epic':
      return 'epic';
    default:
      return 'other';
  }
}

/** Jira statusCategory key (JSON) or name (CSV) → StatusCategory; null if unknown. */
export function mapStatusCategory(value: string | null | undefined): StatusCategory | null {
  switch ((value ?? '').trim().toLowerCase()) {
    case 'new':
    case 'to do':
    case 'todo':
      return 'todo';
    case 'indeterminate':
    case 'in progress':
      return 'in-progress';
    case 'done':
      return 'done';
    default:
      return null;
  }
}

const DONE_LIKE =
  /^(done|closed|resolved|complete|completed|released|cancelled|canceled|rejected)$/i;
const TODO_LIKE =
  /^(to do|todo|open|new|backlog|draft|analysis|reopened|waiting for approval|(ready|selected) for development)$/i;

export function inferStatusCategory(status: string): StatusCategory {
  const name = status.trim();
  if (DONE_LIKE.test(name)) {
    return 'done';
  }
  return TODO_LIKE.test(name) ? 'todo' : 'in-progress';
}

export function parseStoryPoints(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.trim().replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

export function isIssueKey(value: string): boolean {
  return ISSUE_KEY.test(value.trim());
}

/** Distinct values, first appearance wins. */
export function distinct(values: readonly string[]): string[] {
  return [...new Set(values)];
}
