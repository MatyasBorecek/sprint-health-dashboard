import { SPRINT_EXPORT_JSON } from './fixtures/sprint-export.fixture';

interface ExportIssue {
  id: string;
  key: string;
  fields: { parent?: { key: string } } & Record<string, unknown>;
}

interface JiraExport {
  total: number;
  issues: ExportIssue[];
}

/** Keys of copy `n` are the sample's keys shifted by `n * KEY_STRIDE`, so copies never collide. */
const KEY_STRIDE = 1000;

/**
 * A big synthetic Jira JSON export: the sample sprint export (project SHD) repeated `copies` times,
 * with issue keys, ids and parent links renumbered per copy so every issue is distinct and every
 * sub-task still points at its own copy's parent. Pretty-printed like a real export.
 */
export function bigSprintExport(copies: number): string {
  const sample = JSON.parse(SPRINT_EXPORT_JSON) as JiraExport;
  const shift = (key: string, copy: number) =>
    `SHD-${Number(key.slice('SHD-'.length)) + copy * KEY_STRIDE}`;
  const issues = Array.from({ length: copies }, (_, copy) =>
    sample.issues.map((issue) => ({
      ...issue,
      id: String(Number(issue.id) + copy * KEY_STRIDE),
      key: shift(issue.key, copy),
      fields: {
        ...issue.fields,
        ...(issue.fields.parent ? { parent: { key: shift(issue.fields.parent.key, copy) } } : {}),
      },
    })),
  ).flat();
  return JSON.stringify({ ...sample, total: issues.length, issues }, null, 2);
}
