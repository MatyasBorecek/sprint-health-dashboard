import Papa from 'papaparse';
import { detectFormat, stripBom } from './detect-format';
import { DEFAULT_FIELD_MAPPING } from './field-mapping';

/** A JSON field id or CSV column name the user can map a configurable field to. */
export interface FieldOption {
  readonly id: string;
  /** Display text: the Jira field name when the export carries one, else the id. */
  readonly label: string;
}

/** Fields in one export that look like story points / sprint. Default candidates come first. */
export interface FieldCandidates {
  readonly storyPoints: readonly FieldOption[];
  readonly sprint: readonly FieldOption[];
}

const NONE: FieldCandidates = { storyPoints: [], sprint: [] };

const STORY_POINTS_NAME = /story\s*points?/i;
const SPRINT_NAME = /sprint/i;
const LEGACY_SPRINT = /Sprint@|\bname=/;

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Lists the fields of an export that could hold story points or sprints, for the field mapping UI.
 * Never throws: an unreadable file simply has no candidates (the parser reports why it is unreadable).
 */
export function findFieldCandidates(input: {
  readonly fileName: string;
  readonly content: string;
}): FieldCandidates {
  switch (detectFormat(input.fileName, input.content)) {
    case 'jira-json':
      return jsonCandidates(input.content);
    case 'jira-csv':
      return csvCandidates(input.content);
    default:
      return NONE;
  }
}

function jsonCandidates(content: string): FieldCandidates {
  let data: unknown;
  try {
    data = JSON.parse(stripBom(content));
  } catch {
    return NONE;
  }
  const rawIssues = Array.isArray(data)
    ? data
    : isObject(data) && Array.isArray(data['issues'])
      ? data['issues']
      : [];
  const names = isObject(data) && isObject(data['names']) ? data['names'] : {};
  const values = valuesByField(rawIssues);
  const nameOf = (id: string): string | null => {
    const name = names[id];
    return typeof name === 'string' && name.trim() !== '' ? name.trim() : null;
  };
  const option = (id: string): FieldOption => {
    const name = nameOf(id);
    return { id, label: name === null ? id : `${name} (${id})` };
  };
  const pick = (
    defaults: readonly string[],
    namePattern: RegExp,
    looksRight: (v: unknown) => boolean,
  ): FieldOption[] => {
    const matches = [...values.entries()]
      .filter(([id, vs]) => {
        const nonNull = vs.filter((v) => v !== null && !(Array.isArray(v) && v.length === 0));
        if (nonNull.length === 0 || !nonNull.every(looksRight)) {
          return false;
        }
        return (
          id.startsWith('customfield_') ||
          defaults.includes(id) ||
          namePattern.test(nameOf(id) ?? '')
        );
      })
      .map(([id]) => id);
    return defaultsFirst(matches, defaults).map(option);
  };
  return {
    storyPoints: pick(DEFAULT_FIELD_MAPPING.storyPoints, STORY_POINTS_NAME, isNumeric),
    sprint: pick(DEFAULT_FIELD_MAPPING.sprint, SPRINT_NAME, isSprintValue),
  };
}

/** field id → every value it has across the issues, in first-appearance order of the ids. */
function valuesByField(rawIssues: readonly unknown[]): Map<string, unknown[]> {
  const out = new Map<string, unknown[]>();
  for (const raw of rawIssues) {
    const fields = isObject(raw) && isObject(raw['fields']) ? raw['fields'] : {};
    for (const [id, value] of Object.entries(fields)) {
      const values = out.get(id);
      if (values) {
        values.push(value);
      } else {
        out.set(id, [value]);
      }
    }
  }
  return out;
}

function isNumeric(value: unknown): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value));
}

function isSprintValue(value: unknown): boolean {
  const items = Array.isArray(value) ? value : [value];
  return items.every(
    (item) =>
      (isObject(item) && typeof item['name'] === 'string' && 'state' in item) ||
      (typeof item === 'string' && LEGACY_SPRINT.test(item)),
  );
}

function csvCandidates(content: string): FieldCandidates {
  const parsed = Papa.parse<string[]>(stripBom(content), { header: false, preview: 1 });
  const header = parsed.data[0] ?? [];
  const columns = distinctIgnoringCase(header.map((h) => h.trim()).filter((h) => h !== ''));
  const pick = (defaults: readonly string[], pattern: RegExp): FieldOption[] =>
    defaultsFirst(
      columns.filter((c) => pattern.test(c)),
      defaults,
    ).map((id) => ({ id, label: id }));
  return {
    storyPoints: pick(DEFAULT_FIELD_MAPPING.storyPoints, STORY_POINTS_NAME),
    sprint: pick(DEFAULT_FIELD_MAPPING.sprint, SPRINT_NAME),
  };
}

function distinctIgnoringCase(values: readonly string[]): string[] {
  const seen = new Set<string>();
  return values.filter((v) => {
    const key = v.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

/** Ids that are default candidates first (in default order), then the rest in their own order. */
function defaultsFirst(ids: readonly string[], defaults: readonly string[]): string[] {
  const rank = (id: string): number => {
    const i = defaults.findIndex((d) => d.toLowerCase() === id.toLowerCase());
    return i < 0 ? defaults.length : i;
  };
  return ids
    .map((id, order) => ({ id, order, rank: rank(id) }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((x) => x.id);
}
