import { IssueType, Severity } from '../model';
import { IssueFilter, ISSUE_TYPES, SEVERITIES } from './issue-filter';

/** Query param names of an `IssueFilter`. Part of shareable URLs: rename only with a redirect. */
export interface IssueFilterParams {
  readonly q?: string;
  readonly type?: string;
  readonly severity?: string;
  readonly check?: string;
}

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

function isIssueType(value: string): value is IssueType {
  return (ISSUE_TYPES as readonly string[]).includes(value);
}

function isSeverity(value: string): value is Severity {
  return (SEVERITIES as readonly string[]).includes(value);
}

/**
 * Reads a filter from URL query params. Anything unknown or malformed (an unknown type, severity or
 * check id, a repeated param) becomes "any" rather than an error: URLs are user input.
 * Text is kept as typed so the form and the URL stay equal while the user types.
 */
export function issueFilterFromParams(
  params: Readonly<Partial<Record<keyof IssueFilterParams, unknown>>>,
  checkIds: readonly string[],
): IssueFilter {
  const type = asString(params.type);
  const severity = asString(params.severity);
  const check = asString(params.check);
  return {
    text: asString(params.q),
    type: isIssueType(type) ? type : '',
    severity: isSeverity(severity) ? severity : '',
    check: checkIds.includes(check) ? check : '',
  };
}

/** Query params for a filter: only the criteria that are set, so an empty filter gives a clean URL. */
export function issueFilterToParams(filter: IssueFilter): IssueFilterParams {
  return {
    ...(filter.text.trim() ? { q: filter.text } : {}),
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.severity ? { severity: filter.severity } : {}),
    ...(filter.check ? { check: filter.check } : {}),
  };
}
