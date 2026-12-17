import { Issue } from '../domain/model';
import { parseJiraDate } from './dates';
import { stripBom } from './detect-format';
import { FieldMapping } from './field-mapping';
import { ImportError } from './import-error';
import {
  distinct,
  inferStatusCategory,
  isIssueKey,
  mapIssueType,
  mapStatusCategory,
  parseStoryPoints,
} from './issue-fields';
import { inferenceWarning, ParsedIssues } from './types';

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const asString = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const asObject = (v: unknown): Json => (isObject(v) ? v : {});
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function parseJsonExport(content: string, mapping: FieldMapping): ParsedIssues {
  const rawIssues = extractIssues(content);
  if (rawIssues.length === 0) {
    throw new ImportError('The JSON export contains no issues.');
  }
  const issues: Issue[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  let inferred = 0;
  rawIssues.forEach((raw, index) => {
    const result = toIssue(raw, mapping);
    if (typeof result === 'string') {
      warnings.push(`Issue #${index + 1}: ${result}; skipped.`);
    } else if (seen.has(result.issue.key)) {
      warnings.push(`Duplicate issue ${result.issue.key}; skipped.`);
    } else {
      seen.add(result.issue.key);
      issues.push(result.issue);
      inferred += result.inferred ? 1 : 0;
    }
  });
  return { issues, warnings: [...warnings, ...inferenceWarning(inferred)] };
}

function extractIssues(content: string): unknown[] {
  let data: unknown;
  try {
    data = JSON.parse(stripBom(content));
  } catch {
    throw new ImportError('The file is not valid JSON.');
  }
  if (Array.isArray(data)) {
    return data;
  }
  if (isObject(data) && Array.isArray(data['issues'])) {
    return data['issues'];
  }
  throw new ImportError('Expected a Jira search response with an "issues" array.');
}

/** An Issue, or the reason the row is unusable. */
function toIssue(
  raw: unknown,
  mapping: FieldMapping,
): { issue: Issue; inferred: boolean } | string {
  const node = asObject(raw);
  const fields = asObject(node['fields']);
  const key = asString(node['key'])?.trim() ?? '';
  if (!isIssueKey(key)) {
    return 'missing or invalid issue key';
  }
  const created = parseJiraDate(asString(fields['created']));
  if (created === null) {
    return `${key} has no valid created date`;
  }
  const issuetype = asObject(fields['issuetype']);
  const rawType = asString(issuetype['name']) ?? '';
  const status = asString(asObject(fields['status'])['name']) ?? '';
  const mapped = mapStatusCategory(
    asString(asObject(asObject(fields['status'])['statusCategory'])['key']),
  );
  const resolutionDate = asString(fields['resolutiondate']);
  return {
    inferred: mapped === null,
    issue: {
      key,
      summary: asString(fields['summary']) ?? '',
      type: mapIssueType(rawType, issuetype['subtask'] === true),
      rawType,
      status,
      statusCategory: mapped ?? inferStatusCategory(status),
      labels: asArray(fields['labels']).filter((l): l is string => typeof l === 'string'),
      components: asArray(fields['components'])
        .map((c) => asString(asObject(c)['name']))
        .filter((n): n is string => n !== null),
      sprints: readSprints(fields, mapping.sprint),
      storyPoints: readStoryPoints(fields, mapping.storyPoints),
      assignee: asString(asObject(fields['assignee'])['displayName']),
      parentKey: asString(asObject(fields['parent'])['key']),
      created,
      resolved: parseJiraDate(resolutionDate),
    },
  };
}

function readStoryPoints(fields: Json, candidates: readonly string[]): number | null {
  const id = candidates.find((c) => c in fields && fields[c] !== null);
  return id === undefined ? null : parseStoryPoints(fields[id]);
}

function readSprints(fields: Json, candidates: readonly string[]): string[] {
  const id = candidates.find((c) => c in fields && fields[c] !== null);
  if (id === undefined) {
    return [];
  }
  const value = fields[id];
  const names = (Array.isArray(value) ? value : [value])
    .map(sprintName)
    .filter((n): n is string => n !== null);
  return distinct(names);
}

const LEGACY_SPRINT_NAME = /name=([^,\]]*)/;

/** Sprint object {name} or legacy "...Sprint@1a[id=1,state=CLOSED,name=Sprint 41,...]". */
export function sprintName(value: unknown): string | null {
  if (isObject(value)) {
    return asString(value['name'])?.trim() || null;
  }
  if (typeof value === 'string') {
    const legacy = LEGACY_SPRINT_NAME.exec(value);
    return (legacy ? legacy[1] : value).trim() || null;
  }
  return null;
}
