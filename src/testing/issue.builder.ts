import { Issue } from '../app/domain/model';

let seq = 0;

/** Test builder: a valid in-progress story; override only what the test is about. */
export function anIssue(overrides: Partial<Issue> = {}): Issue {
  seq += 1;
  return {
    key: `SHD-${seq}`,
    summary: `Issue ${seq}`,
    type: 'story',
    rawType: 'Story',
    status: 'In Progress',
    statusCategory: 'in-progress',
    labels: [],
    components: [],
    sprints: ['Sprint 42'],
    storyPoints: 3,
    assignee: null,
    parentKey: null,
    created: '2026-12-01T09:00:00.000Z',
    resolved: null,
    ...overrides,
  };
}
