import { HealthConfig } from './health-config';
import { Issue } from './issue';

export type Severity = 'ok' | 'warning' | 'critical';

export interface HealthFinding {
  readonly checkId: string;
  readonly issueKey: string;
  readonly severity: Severity;
  readonly message: string;
}

export interface HealthCheckResult {
  readonly checkId: string;
  readonly title: string;
  readonly severity: Severity;
  /** One sentence for the overview card. */
  readonly summary: string;
  readonly findings: readonly HealthFinding[];
  /** Numbers the trends screen plots, e.g. { unapproved: 3, total: 12 }. Keys are stable per check. */
  readonly metrics: Readonly<Record<string, number>>;
}

export interface HealthContext {
  /** Issues already narrowed to the snapshot's sprint (sub-tasks included). */
  readonly issues: readonly Issue[];
  readonly sprintName: string | null;
  readonly config: HealthConfig;
}

/** A pure rule. Add one = implement this + register it in health-checks.ts. */
export interface HealthCheck {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  evaluate(ctx: HealthContext): HealthCheckResult;
}

export interface SprintHealthReport {
  readonly snapshotId: string;
  readonly sprintName: string | null;
  readonly overall: Severity;
  readonly results: readonly HealthCheckResult[];
}
