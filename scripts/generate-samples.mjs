// Generates the synthetic Jira export fixtures (JSON + CSV) from one dataset.
// Run: node scripts/generate-samples.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

const S41 = 'Sprint 41';
const S42 = 'Sprint 42';
const S43 = 'Sprint 43';
const ADA = 'Ada Example';
const BEN = 'Ben Sample';
const CARA = 'Cara Testova';

const CATEGORY = {
  Draft: 'new',
  Analysis: 'new',
  'Waiting for Approval': 'new',
  Open: 'new',
  'Ready for Development': 'new',
  'In Progress': 'indeterminate',
  'Code Review': 'indeterminate',
  Done: 'done',
};

/** [key, type, summary, status, labels, sprints, points, assignee, parent, created, resolved, components] */
const row = (key, type, summary, status, o = {}) => ({
  key,
  type,
  summary,
  status,
  labels: o.labels ?? [],
  sprints: o.sprints ?? [S42],
  points: o.points ?? null,
  assignee: o.assignee ?? null,
  parent: o.parent ?? null,
  created: o.created ?? '2026-11-20T09:00:00Z',
  resolved: o.resolved ?? null,
  components: o.components ?? [],
});

const ISSUES = [
  // Sprint 41 (closed)
  row('SHD-101', 'Story', 'Export audit log to CSV', 'Done', {
    labels: ['approved'],
    sprints: [S41],
    points: 5,
    assignee: ADA,
    parent: 'SHD-132',
    created: '2026-11-02T08:30:00Z',
    resolved: '2026-11-12T15:45:00Z',
    components: ['Reporting'],
  }),
  row('SHD-102', 'Sub-task', 'Write tests for audit export', 'Done', {
    sprints: [S41],
    assignee: BEN,
    parent: 'SHD-101',
    created: '2026-11-03T10:00:00Z',
    resolved: '2026-11-12T14:00:00Z',
  }),
  row('SHD-103', 'Story', 'Add pagination to user list', 'Done', {
    labels: ['approved'],
    sprints: [S41],
    points: 3,
    assignee: BEN,
    created: '2026-11-02T08:35:00Z',
    resolved: '2026-11-13T11:20:00Z',
  }),
  row('SHD-104', 'Bug', 'Wrong total in invoice footer', 'Done', {
    labels: ['root-cause:code'],
    sprints: [S41],
    points: 2,
    assignee: CARA,
    created: '2026-11-05T13:00:00Z',
    resolved: '2026-11-09T16:10:00Z',
    components: ['Billing'],
  }),
  row('SHD-105', 'Story', 'Bulk import of project members', 'In Progress', {
    labels: ['approved'],
    sprints: [S41, S42],
    points: 8,
    assignee: ADA,
    parent: 'SHD-132',
    created: '2026-11-04T09:15:00Z',
    components: ['Admin'],
  }),
  // Sprint 42 (active): unapproved stories
  row('SHD-110', 'Story', 'Draft: notification preferences', 'Draft', {
    points: 3,
    assignee: CARA,
    created: '2026-12-01T09:00:00Z',
  }),
  row('SHD-111', 'Story', 'Analyse SSO providers', 'Analysis', {
    points: 5,
    assignee: BEN,
    created: '2026-12-01T09:05:00Z',
  }),
  row('SHD-112', 'Story', 'Dark mode for settings', 'Waiting for Approval', {
    points: 2,
    assignee: ADA,
    parent: 'SHD-132',
    created: '2026-12-01T09:10:00Z',
  }),
  row('SHD-113', 'Story', 'Fix "export", then retry the upload, please', 'Open', {
    points: 3,
    created: '2026-12-02T10:00:00Z',
  }),
  // approved / in flight
  row('SHD-114', 'Story', 'Ready: webhook retries', 'Ready for Development', {
    labels: ['approved'],
    points: 5,
    assignee: BEN,
    created: '2026-12-02T10:30:00Z',
    components: ['Integrations'],
  }),
  row('SHD-115', 'Story', 'Search across projects', 'In Progress', {
    labels: ['approved'],
    points: 8,
    assignee: ADA,
    parent: 'SHD-132',
    created: '2026-12-02T11:00:00Z',
    components: ['Search', 'Admin'],
  }),
  row('SHD-116', 'Story', 'Rate limiting for public API', 'Code Review', {
    labels: ['approved', 'test-debt'],
    points: 3,
    assignee: CARA,
    created: '2026-12-02T11:30:00Z',
  }),
  // done stories, with / without test sub-task
  row('SHD-117', 'Story', 'Passwordless login', 'Done', {
    labels: ['approved'],
    points: 5,
    assignee: ADA,
    created: '2026-12-01T12:00:00Z',
    resolved: '2026-12-10T10:30:00Z',
    components: ['Auth'],
  }),
  row('SHD-118', 'Sub-task', 'QA: regression of login flow', 'Done', {
    assignee: BEN,
    parent: 'SHD-117',
    created: '2026-12-03T09:00:00Z',
    resolved: '2026-12-10T09:45:00Z',
  }),
  row('SHD-119', 'Story', 'Cache user permissions', 'Done', {
    labels: ['approved', 'no-tests'],
    points: 3,
    assignee: BEN,
    created: '2026-12-01T12:10:00Z',
    resolved: '2026-12-09T17:00:00Z',
  }),
  row('SHD-120', 'Sub-task', 'Implement permission cache', 'Done', {
    assignee: BEN,
    parent: 'SHD-119',
    created: '2026-12-03T09:10:00Z',
    resolved: '2026-12-09T16:00:00Z',
  }),
  row('SHD-121', 'Story', 'Archive closed projects', 'Done', {
    labels: ['approved'],
    points: 2,
    assignee: CARA,
    created: '2026-12-01T12:20:00Z',
    resolved: '2026-12-08T13:00:00Z',
  }),
  row('SHD-122', 'Story', 'Localise email templates', 'Ready for Development', {
    labels: ['approved'],
    assignee: ADA,
    created: '2026-12-03T14:00:00Z',
  }),
  // bugs
  row('SHD-123', 'Bug', 'Spec contradicts itself on quotas', 'In Progress', {
    labels: ['root-cause:spec'],
    points: 3,
    assignee: ADA,
    created: '2026-12-04T08:00:00Z',
  }),
  row('SHD-124', 'Bug', 'Task description missed edge case', 'Done', {
    labels: ['root-cause:task'],
    points: 1,
    assignee: BEN,
    created: '2026-12-04T08:10:00Z',
    resolved: '2026-12-07T12:00:00Z',
  }),
  row('SHD-125', 'Bug', 'Staging DB out of sync', 'Done', {
    labels: ['root-cause:env'],
    points: 2,
    assignee: CARA,
    created: '2026-12-04T08:20:00Z',
    resolved: '2026-12-05T15:30:00Z',
  }),
  row('SHD-126', 'Bug', 'Feature works as designed but confuses users', 'Open', {
    labels: ['root-cause:product'],
    points: 2,
    created: '2026-12-05T09:00:00Z',
  }),
  row('SHD-127', 'Bug', 'Intermittent timeout on report page', 'Code Review', {
    labels: ['root-cause:unclear'],
    points: 1,
    assignee: ADA,
    created: '2026-12-05T09:10:00Z',
  }),
  row('SHD-128', 'Bug', 'Typo in onboarding mail', 'Open', {
    created: '2026-12-06T09:00:00Z',
  }),
  row('SHD-129', 'Bug', 'Broken link on dashboard\nsecond line of description', 'In Progress', {
    labels: ['regression'],
    points: 1,
    assignee: BEN,
    created: '2026-12-06T09:10:00Z',
  }),
  row('SHD-130', 'Bug', 'Crash when avatar is missing', 'Done', {
    labels: ['root-cause:weird'],
    points: 1,
    assignee: CARA,
    created: '2026-12-06T09:20:00Z',
    resolved: '2026-12-11T09:00:00Z',
  }),
  row('SHD-131', 'Task', 'Rotate staging credentials', 'Done', {
    points: 1,
    assignee: CARA,
    created: '2026-12-07T09:00:00Z',
    resolved: '2026-12-08T09:00:00Z',
  }),
  row('SHD-132', 'Epic', 'Reporting overhaul', 'In Progress', {
    sprints: [],
    assignee: ADA,
    created: '2026-10-15T09:00:00Z',
  }),
  // Sprint 43 (future)
  row('SHD-140', 'Story', 'Scheduled report emails', 'Ready for Development', {
    labels: ['approved'],
    sprints: [S43],
    points: 5,
    assignee: BEN,
    parent: 'SHD-132',
    created: '2026-12-08T09:00:00Z',
    components: ['Reporting'],
  }),
  row('SHD-141', 'Story', 'Draft: usage quotas', 'Draft', {
    sprints: [S43],
    points: 3,
    created: '2026-12-08T09:10:00Z',
  }),
  row('SHD-142', 'Story', 'Tenant-level branding', 'Open', {
    sprints: [S43],
    points: 2,
    assignee: CARA,
    created: '2026-12-08T09:20:00Z',
  }),
];

const idOf = (key) => String(10000 + Number(key.split('-')[1]));
const jiraIso = (iso) => iso.replace('Z', '.000+0000');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function jiraCsvDate(iso) {
  const d = new Date(iso);
  const h = d.getUTCHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const yy = String(d.getUTCFullYear()).slice(2);
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${MONTHS[d.getUTCMonth()]}/${yy} ${h12}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
}

function toJson() {
  const issues = ISSUES.map((i) => ({
    id: idOf(i.key),
    key: i.key,
    fields: {
      summary: i.summary,
      issuetype: { name: i.type, subtask: i.type === 'Sub-task' },
      status: { name: i.status, statusCategory: { key: CATEGORY[i.status] } },
      labels: i.labels,
      components: i.components.map((name) => ({ name })),
      assignee: i.assignee ? { displayName: i.assignee } : null,
      ...(i.parent ? { parent: { key: i.parent } } : {}),
      created: jiraIso(i.created),
      resolutiondate: i.resolved ? jiraIso(i.resolved) : null,
      customfield_10016: i.points,
      customfield_10020: i.sprints.length
        ? i.sprints.map((name) => ({
            id: 40 + Number(name.slice(-2)) - 41 + 1,
            name,
            state: name === S41 ? 'closed' : name === S42 ? 'active' : 'future',
            boardId: 7,
          }))
        : null,
    },
  }));
  return (
    JSON.stringify(
      { expand: 'names,schema', startAt: 0, maxResults: 50, total: issues.length, issues },
      null,
      2,
    ) + '\n'
  );
}

const CATEGORY_CSV = { new: 'To Do', indeterminate: 'In Progress', done: 'Done' };
const csvCell = (v) => (/[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

function toCsv() {
  const maxOf = (f) => Math.max(...ISSUES.map((i) => i[f].length));
  const nLabels = maxOf('labels');
  const nSprints = maxOf('sprints');
  const nComps = maxOf('components');
  const byKey = new Map(ISSUES.map((i) => [i.key, i]));
  const header = [
    'Summary',
    'Issue key',
    'Issue id',
    'Issue Type',
    'Status',
    'Status Category',
    'Project key',
    'Assignee',
    'Created',
    'Resolved',
    'Parent id',
    'Parent',
    ...Array(nLabels).fill('Labels'),
    ...Array(nSprints).fill('Sprint'),
    ...Array(nComps).fill('Component/s'),
    'Custom field (Story point estimate)',
  ];
  const pad = (arr, n) => [...arr, ...Array(n - arr.length).fill('')];
  const rows = ISSUES.map((i) => [
    i.summary,
    i.key,
    idOf(i.key),
    i.type,
    i.status,
    CATEGORY_CSV[CATEGORY[i.status]],
    'SHD',
    i.assignee ?? '',
    jiraCsvDate(i.created),
    i.resolved ? jiraCsvDate(i.resolved) : '',
    i.parent ? idOf(byKey.get(i.parent).key) : '',
    i.parent ?? '',
    ...pad(i.labels, nLabels),
    ...pad(i.sprints, nSprints),
    ...pad(i.components, nComps),
    i.points === null ? '' : String(i.points),
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}

const json = toJson();
const csv = toCsv();
mkdirSync('public/samples', { recursive: true });
mkdirSync('src/testing/fixtures', { recursive: true });
writeFileSync('public/samples/sprint-export.json', json);
writeFileSync('public/samples/sprint-export.csv', csv);
const banner = '// Generated by scripts/generate-samples.mjs. Do not edit.\n';
writeFileSync(
  'src/testing/fixtures/sprint-export.fixture.ts',
  `${banner}export const SPRINT_EXPORT_JSON = ${JSON.stringify(json)};\n\nexport const SPRINT_EXPORT_CSV = ${JSON.stringify(csv)};\n`,
);
console.log(`Generated ${ISSUES.length} issues.`);
