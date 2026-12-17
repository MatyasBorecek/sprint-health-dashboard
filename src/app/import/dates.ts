const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// "17/Dec/26 9:30 AM" or "17/Dec/2026 21:30"
const JIRA_CSV_DATE =
  /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2}|\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i;

// Jira REST writes offsets as +0000, which Date.parse does not accept everywhere.
const COMPACT_OFFSET = /([+-]\d{2})(\d{2})$/;

/** Jira CSV or ISO 8601 → ISO 8601 UTC. CSV dates carry no zone and are taken as UTC. null = unparseable. */
export function parseJiraDate(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  if (text === '') {
    return null;
  }
  const csv = JIRA_CSV_DATE.exec(text);
  if (csv) {
    return fromCsvParts(csv);
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return null;
  }
  const ms = Date.parse(text.replace(COMPACT_OFFSET, '$1:$2'));
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function fromCsvParts(parts: RegExpExecArray): string | null {
  const [, day, mon, yr, hour, minute, second, meridiem] = parts;
  const month = MONTHS.indexOf(mon.toLowerCase());
  if (month < 0) {
    return null;
  }
  let h = Number(hour);
  if (meridiem) {
    if (h < 1 || h > 12) {
      return null;
    }
    h = (h % 12) + (meridiem.toUpperCase() === 'PM' ? 12 : 0);
  }
  const year = yr.length === 2 ? 2000 + Number(yr) : Number(yr);
  const ms = Date.UTC(year, month, Number(day), h, Number(minute), Number(second ?? 0));
  const date = new Date(ms);
  const valid = date.getUTCDate() === Number(day) && date.getUTCMonth() === month;
  return valid ? date.toISOString() : null;
}
