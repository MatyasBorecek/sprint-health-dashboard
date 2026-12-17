import { ImportFormat } from '../domain/model';

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Content sniffing first, file extension as a fallback. null = not recognisable. */
export function detectFormat(fileName: string, content: string): ImportFormat | null {
  const text = stripBom(content).trimStart();
  if (text.startsWith('{') || text.startsWith('[')) {
    return 'jira-json';
  }
  const name = fileName.toLowerCase();
  if (name.endsWith('.csv')) {
    return 'jira-csv';
  }
  if (name.endsWith('.json')) {
    return 'jira-json';
  }
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  return firstLine.includes(',') && /issue key|summary/i.test(firstLine) ? 'jira-csv' : null;
}
