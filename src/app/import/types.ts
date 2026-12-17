import { Issue } from '../domain/model';

/** What one parser returns before the shared post-processing. */
export interface ParsedIssues {
  readonly issues: Issue[];
  readonly warnings: string[];
}

/** Status category had to be guessed for this many issues → one warning. */
export function inferenceWarning(count: number): string[] {
  return count === 0
    ? []
    : [`Status category missing for ${count} issue(s); inferred from the status name.`];
}
