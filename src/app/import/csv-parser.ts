import Papa from 'papaparse';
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

type Row = readonly string[];

/** Header → indexes of every column with that (case-insensitive) name; Jira repeats headers. */
class Columns {
  private readonly byName = new Map<string, number[]>();

  constructor(header: Row) {
    header.forEach((name, index) => {
      const key = name.trim().toLowerCase();
      this.byName.set(key, [...(this.byName.get(key) ?? []), index]);
    });
  }

  indexes(name: string): readonly number[] {
    return this.byName.get(name.toLowerCase()) ?? [];
  }

  /** The first candidate that exists as a column, with all its repeated indexes. */
  firstOf(candidates: readonly string[]): readonly number[] {
    for (const candidate of candidates) {
      const found = this.indexes(candidate);
      if (found.length > 0) {
        return found;
      }
    }
    return [];
  }
}

const values = (row: Row, indexes: readonly number[]): string[] =>
  indexes.map((i) => (row[i] ?? '').trim()).filter((v) => v !== '');

const first = (row: Row, indexes: readonly number[]): string => values(row, indexes)[0] ?? '';

export function parseCsvExport(content: string, mapping: FieldMapping): ParsedIssues {
  const parsed = Papa.parse<string[]>(stripBom(content), { header: false, skipEmptyLines: true });
  const [header, ...rows] = parsed.data;
  if (!header) {
    throw new ImportError('The CSV file is empty.');
  }
  const columns = new Columns(header);
  const required = ['Issue key', 'Issue Type', 'Status'];
  const missing = required.filter((name) => columns.indexes(name).length === 0);
  if (missing.length > 0) {
    throw new ImportError(`The CSV file is missing required column(s): ${missing.join(', ')}.`);
  }
  if (rows.length === 0) {
    throw new ImportError('The CSV export contains no issues.');
  }
  const issues: Issue[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  let inferred = 0;
  rows.forEach((row, i) => {
    const line = i + 2;
    const result = toIssue(row, columns, mapping);
    if (typeof result === 'string') {
      warnings.push(`Row ${line}: ${result}; skipped.`);
    } else if (seen.has(result.issue.key)) {
      warnings.push(`Duplicate issue ${result.issue.key} (row ${line}); skipped.`);
    } else {
      seen.add(result.issue.key);
      issues.push(result.issue);
      inferred += result.inferred ? 1 : 0;
    }
  });
  return { issues, warnings: [...warnings, ...inferenceWarning(inferred)] };
}

function toIssue(
  row: Row,
  columns: Columns,
  mapping: FieldMapping,
): { issue: Issue; inferred: boolean } | string {
  const key = first(row, columns.indexes('Issue key'));
  if (!isIssueKey(key)) {
    return 'missing or invalid issue key';
  }
  const created = parseJiraDate(first(row, columns.indexes('Created')));
  if (created === null) {
    return `${key} has no valid created date`;
  }
  const rawType = first(row, columns.indexes('Issue Type'));
  const status = first(row, columns.indexes('Status'));
  const mapped = mapStatusCategory(first(row, columns.indexes('Status Category')));
  return {
    inferred: mapped === null,
    issue: {
      key,
      summary: first(row, columns.indexes('Summary')),
      type: mapIssueType(rawType),
      rawType,
      status,
      statusCategory: mapped ?? inferStatusCategory(status),
      labels: values(row, columns.indexes('Labels')),
      components: values(row, columns.indexes('Component/s')),
      sprints: distinct(values(row, columns.firstOf(mapping.sprint))),
      storyPoints: parseStoryPoints(first(row, columns.firstOf(mapping.storyPoints))),
      assignee: first(row, columns.indexes('Assignee')) || null,
      parentKey: parentKey(row, columns),
      created,
      resolved: parseJiraDate(first(row, columns.indexes('Resolved'))),
    },
  };
}

/** "Parent", "Parent key" or "Parent id" - whichever holds an issue key. */
function parentKey(row: Row, columns: Columns): string | null {
  for (const name of ['Parent', 'Parent key', 'Parent id']) {
    const value = first(row, columns.indexes(name));
    if (isIssueKey(value)) {
      return value;
    }
  }
  return null;
}
