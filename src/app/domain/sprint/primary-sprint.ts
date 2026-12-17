import { Issue } from '../model';

/**
 * The sprint an export is "about": the one the most issues belong to. Ties go to the later sprint
 * (an issue's sprints are oldest first, so carry-overs point backwards). `null` when no issue has a sprint.
 */
export function primarySprint(issues: readonly Issue[]): string | null {
  const counts = new Map<string, number>();
  const order = new Map<string, number>();
  for (const issue of issues) {
    issue.sprints.forEach((sprint, index) => {
      counts.set(sprint, (counts.get(sprint) ?? 0) + 1);
      order.set(sprint, Math.max(order.get(sprint) ?? 0, index));
    });
  }
  let best: string | null = null;
  for (const [sprint, count] of counts) {
    if (best === null) {
      best = sprint;
      continue;
    }
    const bestCount = counts.get(best) ?? 0;
    if (
      count > bestCount ||
      (count === bestCount && (order.get(sprint) ?? 0) > (order.get(best) ?? 0))
    ) {
      best = sprint;
    }
  }
  return best;
}
