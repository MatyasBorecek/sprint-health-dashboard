import {
  SPRINT_EXPORT_CSV,
  SPRINT_EXPORT_JSON,
} from '../../testing/fixtures/sprint-export.fixture';
import { Issue } from '../domain/model';
import { ImportError, parseJiraExport } from './index';

const fromJson = () =>
  parseJiraExport({ fileName: 'sprint-export.json', content: SPRINT_EXPORT_JSON });
const fromCsv = () =>
  parseJiraExport({ fileName: 'sprint-export.csv', content: SPRINT_EXPORT_CSV });
const byKey = (issues: readonly Issue[], key: string): Issue => {
  const found = issues.find((i) => i.key === key);
  if (!found) {
    throw new Error(`missing ${key}`);
  }
  return found;
};

const jsonOf = (...issues: unknown[]) =>
  JSON.stringify({ issues: issues.map((fields, i) => ({ key: `SHD-${i + 1}`, fields })) });
const baseFields = {
  summary: 'S',
  issuetype: { name: 'Story' },
  status: { name: 'Open', statusCategory: { key: 'new' } },
  created: '2026-12-01T09:00:00.000+0000',
};

describe('parseJiraExport: JSON fixture', () => {
  const result = fromJson();

  it('reads every issue and reports the sprints in order', () => {
    expect(result.format).toBe('jira-json');
    expect(result.issues.length).toBe(31);
    expect(result.sprintNames).toEqual(['Sprint 41', 'Sprint 42', 'Sprint 43']);
    expect(result.warnings).toEqual([]);
  });

  it('maps one story completely', () => {
    expect(byKey(result.issues, 'SHD-101')).toEqual({
      key: 'SHD-101',
      summary: 'Export audit log to CSV',
      type: 'story',
      rawType: 'Story',
      status: 'Done',
      statusCategory: 'done',
      labels: ['approved'],
      components: ['Reporting'],
      sprints: ['Sprint 41'],
      storyPoints: 5,
      assignee: 'Ada Example',
      parentKey: 'SHD-132',
      created: '2026-11-02T08:30:00.000Z',
      resolved: '2026-11-12T15:45:00.000Z',
    });
  });

  it('keeps carry-over order and handles missing values', () => {
    expect(byKey(result.issues, 'SHD-105').sprints).toEqual(['Sprint 41', 'Sprint 42']);
    expect(byKey(result.issues, 'SHD-122').storyPoints).toBeNull();
    expect(byKey(result.issues, 'SHD-132')).toMatchObject({ type: 'epic', sprints: [] });
    expect(byKey(result.issues, 'SHD-102')).toMatchObject({ type: 'subtask', rawType: 'Sub-task' });
  });

  it('maps status categories', () => {
    expect(byKey(result.issues, 'SHD-110').statusCategory).toBe('todo');
    expect(byKey(result.issues, 'SHD-115').statusCategory).toBe('in-progress');
    expect(byKey(result.issues, 'SHD-117').statusCategory).toBe('done');
  });
});

describe('parseJiraExport: JSON details', () => {
  it('parses bare arrays and legacy sprint strings', () => {
    const legacy = (n: number, name: string) =>
      `com.atlassian.greenhopper.service.sprint.Sprint@1a${n}[id=${n},state=CLOSED,name=${name},goal=]`;
    const content = JSON.stringify([
      {
        key: 'SHD-1',
        fields: {
          ...baseFields,
          customfield_10020: [legacy(1, 'Sprint 41'), legacy(2, 'Sprint 42')],
          customfield_10016: '3',
        },
      },
    ]);
    const result = parseJiraExport({ fileName: 'a.json', content });
    expect(result.issues[0].sprints).toEqual(['Sprint 41', 'Sprint 42']);
    expect(result.issues[0].storyPoints).toBe(3);
    expect(result.sprintNames).toEqual(['Sprint 41', 'Sprint 42']);
  });

  it('honours a custom field mapping', () => {
    const content = jsonOf({
      ...baseFields,
      customfield_99: 8,
      customfield_98: [{ name: 'Alpha' }],
    });
    const result = parseJiraExport(
      { fileName: 'a.json', content },
      { storyPoints: ['customfield_99'], sprint: ['customfield_98'] },
    );
    expect(result.issues[0]).toMatchObject({ storyPoints: 8, sprints: ['Alpha'] });
  });

  it('uses the subtask flag and infers a missing status category once', () => {
    const noCategory = (name: string) => ({ ...baseFields, status: { name } });
    const content = jsonOf(
      { ...noCategory('Done'), issuetype: { name: 'Custom', subtask: true } },
      noCategory('Backlog'),
      noCategory('Code Review'),
    );
    const result = parseJiraExport({ fileName: 'a.json', content });
    expect(result.issues.map((i) => i.statusCategory)).toEqual(['done', 'todo', 'in-progress']);
    expect(result.issues[0].type).toBe('subtask');
    expect(result.warnings.length).toBe(1);
  });

  it('defaults missing optional fields to empty text, null or no values', () => {
    const content = jsonOf({ created: '2026-12-01T09:00:00.000+0000' });
    const [issue] = parseJiraExport({ fileName: 'a.json', content }).issues;
    expect(issue).toMatchObject({
      summary: '',
      rawType: '',
      type: 'other',
      status: '',
      labels: [],
      components: [],
      sprints: [],
      storyPoints: null,
      assignee: null,
      parentKey: null,
      resolved: null,
    });
  });

  it('reads a single sprint object and drops sprint values without a name', () => {
    const one = jsonOf({
      ...baseFields,
      customfield_10020: { name: ' Sprint 42 ', state: 'active' },
    });
    const blanks = jsonOf({
      ...baseFields,
      customfield_10020: [{ name: '  ' }, { id: 7 }, '', 42, 'Sprint 43', 'x[id=1,name=]'],
    });
    expect(parseJiraExport({ fileName: 'a.json', content: one }).issues[0].sprints).toEqual([
      'Sprint 42',
    ]);
    expect(parseJiraExport({ fileName: 'a.json', content: blanks }).issues[0].sprints).toEqual([
      'Sprint 43',
    ]);
  });

  it('turns bad rows into warnings and skips them', () => {
    const content = JSON.stringify({
      issues: [
        { key: 'SHD-1', fields: baseFields },
        { fields: baseFields },
        { key: 'SHD-3', fields: { ...baseFields, created: 'nope' } },
        { key: 'SHD-1', fields: baseFields },
        'garbage',
      ],
    });
    const result = parseJiraExport({ fileName: 'a.json', content });
    expect(result.issues.map((i) => i.key)).toEqual(['SHD-1']);
    expect(result.warnings.length).toBe(4);
  });
});

describe('parseJiraExport: CSV fixture', () => {
  const result = fromCsv();

  it('reads every issue and collects repeated columns', () => {
    expect(result.format).toBe('jira-csv');
    expect(result.issues.length).toBe(31);
    expect(result.sprintNames).toEqual(['Sprint 41', 'Sprint 42', 'Sprint 43']);
    expect(result.warnings).toEqual([]);
    expect(byKey(result.issues, 'SHD-105').sprints).toEqual(['Sprint 41', 'Sprint 42']);
    expect(byKey(result.issues, 'SHD-116').labels).toEqual(['approved', 'test-debt']);
    expect(byKey(result.issues, 'SHD-115').components).toEqual(['Search', 'Admin']);
  });

  it('parses Jira dates, points and parents', () => {
    expect(byKey(result.issues, 'SHD-117')).toMatchObject({
      created: '2026-12-01T12:00:00.000Z',
      resolved: '2026-12-10T10:30:00.000Z',
      storyPoints: 5,
      statusCategory: 'done',
    });
    expect(byKey(result.issues, 'SHD-122').storyPoints).toBeNull();
    expect(byKey(result.issues, 'SHD-118').parentKey).toBe('SHD-117');
    expect(byKey(result.issues, 'SHD-128').assignee).toBeNull();
  });

  it('keeps quoted commas and newlines in the summary', () => {
    expect(byKey(result.issues, 'SHD-113').summary).toBe(
      'Fix "export", then retry the upload, please',
    );
    expect(byKey(result.issues, 'SHD-129').summary).toBe(
      'Broken link on dashboard\nsecond line of description',
    );
  });

  it('infers the status category when the column is missing, with one warning', () => {
    const csv = [
      'Summary,Issue key,Issue Type,Status,Created,Parent id,Parent',
      'A,SHD-1,Story,Done,17/Dec/26 9:30 AM,,',
      'B,SHD-2,Story,Open,17/Dec/26 9:30 AM,10001,',
      'C,SHD-3,Bug,Code Review,2026-12-17T09:30:00Z,,SHD-1',
    ].join('\n');
    const r = parseJiraExport({ fileName: 'a.csv', content: csv });
    expect(r.issues.map((i) => i.statusCategory)).toEqual(['done', 'todo', 'in-progress']);
    expect(r.issues[2].parentKey).toBe('SHD-1');
    expect(r.issues[1].parentKey).toBeNull();
    expect(r.issues[0].created).toBe('2026-12-17T09:30:00.000Z');
    expect(r.warnings.length).toBe(1);
  });

  it('turns bad rows into warnings and skips them', () => {
    const csv = [
      'Summary,Issue key,Issue Type,Status,Status Category,Created',
      'A,SHD-1,Story,Done,Done,17/Dec/26 9:30 AM',
      'B,,Story,Done,Done,17/Dec/26 9:30 AM',
      'C,SHD-3,Story,Done,Done,not a date',
      'D,SHD-1,Story,Done,Done,17/Dec/26 9:30 AM',
    ].join('\n');
    const r = parseJiraExport({ fileName: 'a.csv', content: csv });
    expect(r.issues.map((i) => i.key)).toEqual(['SHD-1']);
    expect(r.warnings.length).toBe(3);
  });

  it('treats cells missing from a short row as empty', () => {
    const csv = [
      'Issue key,Issue Type,Status,Created,Summary,Labels,Labels',
      'SHD-1,Story,Open,17/Dec/26 9:30 AM,Short row',
    ].join('\n');
    const r = parseJiraExport({ fileName: 'a.csv', content: csv });
    expect(r.issues[0]).toMatchObject({ key: 'SHD-1', summary: 'Short row', labels: [] });
  });
});

describe('parseJiraExport: equivalence', () => {
  it('JSON and CSV fixtures yield equal issue lists', () => {
    expect(fromCsv().issues).toEqual(fromJson().issues);
  });
});

describe('parseJiraExport: ImportError', () => {
  const fails = (fileName: string, content: string) => () => parseJiraExport({ fileName, content });

  it('rejects unrecognised, malformed and empty files', () => {
    expect(fails('notes.txt', 'hello')).toThrowError(ImportError);
    expect(fails('a.json', '{ not json')).toThrowError(ImportError);
    expect(fails('a.json', '{"foo": 1}')).toThrowError(ImportError);
    expect(fails('a.json', '{"issues": []}')).toThrowError(ImportError);
    expect(fails('a.csv', '')).toThrowError(ImportError);
  });

  it('rejects CSV without the key column or without rows', () => {
    expect(fails('a.csv', 'Summary,Status\nA,Done')).toThrowError(/Issue key/);
    expect(fails('a.csv', 'Summary,Issue key,Issue Type,Status')).toThrowError(ImportError);
  });

  it('rejects a file where every row is unusable', () => {
    expect(fails('a.json', '{"issues":[{"fields":{}}]}')).toThrowError(ImportError);
  });
});
