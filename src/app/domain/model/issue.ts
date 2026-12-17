/**
 * Normalised Jira issue. Every importer (JSON, CSV) maps its input onto this shape;
 * nothing downstream knows which format the data came from.
 */
export type IssueType = 'story' | 'bug' | 'task' | 'subtask' | 'epic' | 'other';

export type StatusCategory = 'todo' | 'in-progress' | 'done';

export interface Issue {
  readonly key: string;
  readonly summary: string;
  readonly type: IssueType;
  /** Issue type name exactly as Jira exported it, e.g. "Story", "Sub-task". */
  readonly rawType: string;
  readonly status: string;
  readonly statusCategory: StatusCategory;
  readonly labels: readonly string[];
  readonly components: readonly string[];
  /** Sprint names, oldest first. An issue carried over has more than one. */
  readonly sprints: readonly string[];
  readonly storyPoints: number | null;
  readonly assignee: string | null;
  readonly parentKey: string | null;
  /** ISO 8601. */
  readonly created: string;
  /** ISO 8601, or null while unresolved. */
  readonly resolved: string | null;
}
