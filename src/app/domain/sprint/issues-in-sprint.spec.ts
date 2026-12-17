import { anIssue } from '../../../testing/issue.builder';
import { isCarryOver, issuesInSprint } from './issues-in-sprint';

describe('issuesInSprint', () => {
  it('returns everything for null', () => {
    const issues = [anIssue(), anIssue({ sprints: [] })];
    expect(issuesInSprint(issues, null)).toEqual(issues);
  });

  it('keeps issues of the sprint and drops others', () => {
    const inSprint = anIssue({ sprints: ['S1', 'S2'] });
    const other = anIssue({ sprints: ['S1'] });
    expect(issuesInSprint([inSprint, other], 'S2')).toEqual([inSprint]);
  });

  it('includes sub-tasks of included issues even without a sprint', () => {
    const story = anIssue({ sprints: ['S2'] });
    const sub = anIssue({ type: 'subtask', sprints: [], parentKey: story.key });
    const foreignSub = anIssue({ type: 'subtask', sprints: [], parentKey: 'X-1' });
    expect(issuesInSprint([story, sub, foreignSub], 'S2')).toEqual([story, sub]);
  });
});

describe('isCarryOver', () => {
  it('is true only when an earlier sprint precedes the given one', () => {
    expect(isCarryOver(anIssue({ sprints: ['S1', 'S2'] }), 'S2')).toBe(true);
    expect(isCarryOver(anIssue({ sprints: ['S2'] }), 'S2')).toBe(false);
    expect(isCarryOver(anIssue({ sprints: ['S1'] }), 'S2')).toBe(false);
  });
});
