import { HealthCheck } from '../model';
import { bugRootCausesCheck } from './checks/bug-root-causes';
import { carryOverCheck } from './checks/carry-over';
import { testDebtCheck } from './checks/test-debt';
import { unapprovedStoriesCheck } from './checks/unapproved-stories';
import { unestimatedStoriesCheck } from './checks/unestimated-stories';

/** Order = display order. */
export const HEALTH_CHECKS: readonly HealthCheck[] = [
  unapprovedStoriesCheck,
  bugRootCausesCheck,
  testDebtCheck,
  carryOverCheck,
  unestimatedStoriesCheck,
];

export function findCheck(id: string): HealthCheck | undefined {
  return HEALTH_CHECKS.find((check) => check.id === id);
}
