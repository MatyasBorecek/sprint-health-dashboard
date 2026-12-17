import { anIssue } from '../../../testing/issue.builder';
import { primarySprint } from './primary-sprint';

describe('primarySprint', () => {
  it('returns null for an empty export', () => {
    expect(primarySprint([])).toBeNull();
  });

  it('returns null when no issue has a sprint', () => {
    expect(primarySprint([anIssue({ sprints: [] })])).toBeNull();
  });

  it('picks the sprint most issues belong to', () => {
    const issues = [
      anIssue({ sprints: ['Sprint 41', 'Sprint 42'] }),
      anIssue({ sprints: ['Sprint 42'] }),
      anIssue({ sprints: ['Sprint 43'] }),
    ];
    expect(primarySprint(issues)).toBe('Sprint 42');
  });

  it('prefers the later sprint on a tie', () => {
    const issues = [anIssue({ sprints: ['Sprint 41', 'Sprint 42'] })];
    expect(primarySprint(issues)).toBe('Sprint 42');
  });
});
