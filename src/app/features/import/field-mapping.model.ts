import { FieldMapping } from '../../data-access';

/** Mapping form value: a field id / column name, or '' for "Automatic" (the default candidates). */
export interface FieldMappingFormValue {
  readonly storyPoints: string;
  readonly sprint: string;
}

export const AUTOMATIC_MAPPING: FieldMappingFormValue = { storyPoints: '', sprint: '' };

/** Only fields the user picked; the parser falls back to its defaults for the rest. */
export function toFieldMapping(value: FieldMappingFormValue): Partial<FieldMapping> {
  return {
    ...(value.storyPoints === '' ? {} : { storyPoints: [value.storyPoints] }),
    ...(value.sprint === '' ? {} : { sprint: [value.sprint] }),
  };
}
