import { ImportFormat, Issue } from '../domain/model';
import { parseCsvExport } from './csv-parser';
import { detectFormat } from './detect-format';
import { FieldMapping, resolveMapping } from './field-mapping';
import { ImportError } from './import-error';
import { parseJsonExport } from './json-parser';

export interface ParseResult {
  readonly format: ImportFormat;
  readonly issues: Issue[];
  /** Distinct, in sprint order (first appearance across the issues' ordered sprint lists). */
  readonly sprintNames: string[];
  readonly warnings: string[];
}

export function parseJiraExport(
  input: { fileName: string; content: string },
  mapping?: Partial<FieldMapping>,
): ParseResult {
  const format = detectFormat(input.fileName, input.content);
  if (format === null) {
    throw new ImportError('Unrecognised file: expected a Jira JSON or CSV export.');
  }
  const resolved = resolveMapping(mapping);
  const { issues, warnings } =
    format === 'jira-json'
      ? parseJsonExport(input.content, resolved)
      : parseCsvExport(input.content, resolved);
  if (issues.length === 0) {
    throw new ImportError('No usable issues found in the file.');
  }
  return { format, issues, sprintNames: sprintNamesOf(issues), warnings };
}

function sprintNamesOf(issues: readonly Issue[]): string[] {
  return [...new Set(issues.flatMap((issue) => issue.sprints))];
}
