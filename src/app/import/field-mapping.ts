/** Candidate JSON field ids / CSV column names for configurable fields. First match wins. */
export interface FieldMapping {
  readonly storyPoints: readonly string[];
  readonly sprint: readonly string[];
}

export const DEFAULT_FIELD_MAPPING: FieldMapping = {
  storyPoints: [
    'customfield_10016',
    'customfield_10026',
    'Story Points',
    'Story point estimate',
    'Custom field (Story Points)',
    'Custom field (Story point estimate)',
  ],
  sprint: ['customfield_10020', 'Sprint'],
};

export function resolveMapping(partial: Partial<FieldMapping> | undefined): FieldMapping {
  return {
    storyPoints: partial?.storyPoints ?? DEFAULT_FIELD_MAPPING.storyPoints,
    sprint: partial?.sprint ?? DEFAULT_FIELD_MAPPING.sprint,
  };
}
