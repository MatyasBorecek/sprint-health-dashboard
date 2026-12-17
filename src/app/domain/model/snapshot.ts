import { Issue } from './issue';

export type ImportFormat = 'jira-json' | 'jira-csv';

/** One imported file. Trends are computed across snapshots. */
export interface ImportSnapshot {
  readonly id: string;
  /** ISO 8601. */
  readonly importedAt: string;
  readonly fileName: string;
  readonly format: ImportFormat;
  /** The sprint the user picked as "the" sprint of this snapshot; null = whole export. */
  readonly sprintName: string | null;
  readonly issues: readonly Issue[];
  readonly warnings: readonly string[];
}

/** List-view projection, so listing snapshots never loads every issue. */
export type SnapshotMeta = Omit<ImportSnapshot, 'issues'> & { readonly issueCount: number };
