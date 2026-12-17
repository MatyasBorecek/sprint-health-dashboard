import {
  distinct,
  inferStatusCategory,
  isIssueKey,
  mapIssueType,
  mapStatusCategory,
  parseStoryPoints,
} from './issue-fields';

describe('mapIssueType', () => {
  it('maps the standard Jira types case-insensitively', () => {
    expect(mapIssueType(' Story ')).toBe('story');
    expect(mapIssueType('BUG')).toBe('bug');
    expect(mapIssueType('Task')).toBe('task');
    expect(mapIssueType('Sub-task')).toBe('subtask');
    expect(mapIssueType('Subtask')).toBe('subtask');
    expect(mapIssueType('Epic')).toBe('epic');
  });

  it('maps any other type to "other"', () => {
    expect(mapIssueType('Spike')).toBe('other');
    expect(mapIssueType('')).toBe('other');
  });

  it('trusts the subtask flag over the type name', () => {
    expect(mapIssueType('Spike', true)).toBe('subtask');
  });
});

describe('mapStatusCategory', () => {
  it('maps JSON keys and CSV names', () => {
    expect(mapStatusCategory('new')).toBe('todo');
    expect(mapStatusCategory('To Do')).toBe('todo');
    expect(mapStatusCategory('indeterminate')).toBe('in-progress');
    expect(mapStatusCategory('In Progress')).toBe('in-progress');
    expect(mapStatusCategory(' Done ')).toBe('done');
  });

  it('returns null for an unknown or missing category', () => {
    expect(mapStatusCategory('Waiting')).toBeNull();
    expect(mapStatusCategory(undefined)).toBeNull();
  });
});

describe('inferStatusCategory', () => {
  it('guesses the category from common status names', () => {
    expect(inferStatusCategory('Closed')).toBe('done');
    expect(inferStatusCategory('Waiting for approval')).toBe('todo');
    expect(inferStatusCategory('Selected for Development')).toBe('todo');
    expect(inferStatusCategory('In Review')).toBe('in-progress');
  });
});

describe('parseStoryPoints', () => {
  it('reads finite numbers and numeric text, including a decimal comma', () => {
    expect(parseStoryPoints(3)).toBe(3);
    expect(parseStoryPoints(' 5 ')).toBe(5);
    expect(parseStoryPoints('2,5')).toBe(2.5);
  });

  it('returns null for non-finite numbers, non-numeric text and other values', () => {
    expect(parseStoryPoints(Number.NaN)).toBeNull();
    expect(parseStoryPoints(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parseStoryPoints('three')).toBeNull();
    expect(parseStoryPoints('  ')).toBeNull();
    expect(parseStoryPoints(null)).toBeNull();
    expect(parseStoryPoints({ value: 3 })).toBeNull();
  });
});

describe('isIssueKey', () => {
  it('accepts PROJECT-123 keys, ignoring surrounding spaces', () => {
    expect(isIssueKey('SHD-1')).toBe(true);
    expect(isIssueKey(' A_B2-42 ')).toBe(true);
  });

  it('rejects lowercase, missing numbers and plain ids', () => {
    expect(isIssueKey('shd-1')).toBe(false);
    expect(isIssueKey('SHD-')).toBe(false);
    expect(isIssueKey('10001')).toBe(false);
  });
});

describe('distinct', () => {
  it('drops repeats and keeps first-appearance order', () => {
    expect(distinct(['b', 'a', 'b', 'c', 'a'])).toEqual(['b', 'a', 'c']);
  });
});
