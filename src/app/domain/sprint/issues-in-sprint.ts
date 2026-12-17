import { Issue } from '../model';

/**
 * Narrows an export to one sprint. Sub-tasks often carry no sprint of their own,
 * so those whose parent is in the sprint are included too. `null` keeps everything.
 */
export function issuesInSprint(issues: readonly Issue[], sprintName: string | null): Issue[] {
  if (sprintName === null) {
    return [...issues];
  }
  const direct = issues.filter((issue) => issue.sprints.includes(sprintName));
  const directKeySet: ReadonlySet<string> = new Set(direct.map((issue) => issue.key));
  return issues.filter(
    (issue) =>
      directKeySet.has(issue.key) ||
      (issue.parentKey !== null && directKeySet.has(issue.parentKey)),
  );
}

/** True when the issue is in `sprintName` and was already in an earlier sprint (sprints are oldest first). */
export function isCarryOver(issue: Issue, sprintName: string): boolean {
  return issue.sprints.indexOf(sprintName) > 0;
}
