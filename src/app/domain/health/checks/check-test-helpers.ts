import { DEFAULT_HEALTH_CONFIG, HealthConfig, HealthContext, Issue } from '../../model';

export function ctxOf(
  issues: readonly Issue[],
  config: HealthConfig = DEFAULT_HEALTH_CONFIG,
  sprintName: string | null = 'Sprint 42',
): HealthContext {
  return { issues, sprintName, config };
}
