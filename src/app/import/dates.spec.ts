import { parseJiraDate } from './dates';

describe('parseJiraDate', () => {
  it('parses Jira CSV dates as UTC', () => {
    expect(parseJiraDate('17/Dec/26 9:30 AM')).toBe('2026-12-17T09:30:00.000Z');
    expect(parseJiraDate('17/Dec/26 9:30 PM')).toBe('2026-12-17T21:30:00.000Z');
    expect(parseJiraDate('01/Jan/26 12:05 AM')).toBe('2026-01-01T00:05:00.000Z');
    expect(parseJiraDate('01/Jan/26 12:05 PM')).toBe('2026-01-01T12:05:00.000Z');
    expect(parseJiraDate('5/mar/2026 17:45')).toBe('2026-03-05T17:45:00.000Z');
  });

  it('accepts ISO 8601, including the compact Jira offset', () => {
    expect(parseJiraDate('2026-12-01T09:00:00.000+0000')).toBe('2026-12-01T09:00:00.000Z');
    expect(parseJiraDate('2026-12-01T10:00:00+01:00')).toBe('2026-12-01T09:00:00.000Z');
    expect(parseJiraDate('2026-12-01')).toBe('2026-12-01T00:00:00.000Z');
  });

  it('returns null for empty or garbage input', () => {
    expect(parseJiraDate('')).toBeNull();
    expect(parseJiraDate(null)).toBeNull();
    expect(parseJiraDate('yesterday')).toBeNull();
    expect(parseJiraDate('31/Feb/26 9:30 AM')).toBeNull();
    expect(parseJiraDate('17/Xyz/26 9:30 AM')).toBeNull();
  });

  it('rejects 12-hour clock times with an hour outside 1–12', () => {
    expect(parseJiraDate('17/Dec/26 0:30 AM')).toBeNull();
    expect(parseJiraDate('17/Dec/26 13:30 PM')).toBeNull();
  });

  it('rejects ISO-looking dates that do not exist', () => {
    expect(parseJiraDate('2026-13-45T09:00:00Z')).toBeNull();
  });
});
