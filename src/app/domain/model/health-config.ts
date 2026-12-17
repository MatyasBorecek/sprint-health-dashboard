/**
 * User-tunable rules. Stored in IndexedDB, edited on the import screen.
 * Every health check reads only its own slice.
 */
export interface HealthConfig {
  readonly approval: {
    /**
     * 'status': a story is unapproved while its status is in unapprovedStatuses.
     * 'label': a story is unapproved unless it carries one of approvedLabels.
     * Comparison is case-insensitive in both modes.
     */
    readonly mode: 'status' | 'label';
    readonly unapprovedStatuses: readonly string[];
    readonly approvedLabels: readonly string[];
  };
  readonly rootCause: {
    /** Labels like "root-cause:spec" → prefix "root-cause:". */
    readonly labelPrefix: string;
    readonly knownCauses: readonly string[];
  };
  readonly testDebt: {
    /** Labels that mark an issue as carrying test debt. */
    readonly debtLabels: readonly string[];
    /** A done story without a sub-task whose summary matches this (case-insensitive regex) has test debt. */
    readonly testSubtaskPattern: string;
  };
}

export const DEFAULT_HEALTH_CONFIG: HealthConfig = {
  approval: {
    mode: 'status',
    unapprovedStatuses: ['Draft', 'Analysis', 'Waiting for Approval', 'Open'],
    approvedLabels: ['approved'],
  },
  rootCause: {
    labelPrefix: 'root-cause:',
    knownCauses: ['spec', 'task', 'code', 'env', 'product', 'unclear'],
  },
  testDebt: {
    debtLabels: ['test-debt', 'no-tests'],
    testSubtaskPattern: '\\b(tests?|qa|e2e)\\b',
  },
};
