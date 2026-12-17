import { anIssue } from '../../../../testing/issue.builder';
import { ctxOf } from './check-test-helpers';
import { unestimatedStoriesCheck } from './unestimated-stories';

const bare = () => anIssue({ storyPoints: null });
const sized = () => anIssue({ storyPoints: 5 });

describe('unestimated-stories', () => {
  it('is ok when all stories are estimated', () => {
    expect(unestimatedStoriesCheck.evaluate(ctxOf([sized()])).severity).toBe('ok');
  });

  it('warns for 1 of 10', () => {
    const r = unestimatedStoriesCheck.evaluate(
      ctxOf([bare(), ...Array.from({ length: 9 }, sized)]),
    );
    expect(r.severity).toBe('warning');
    expect(r.metrics).toEqual({ unestimated: 1, stories: 10 });
    expect(r.findings).toHaveLength(1);
  });

  it('is critical above 30 percent or from 3', () => {
    expect(unestimatedStoriesCheck.evaluate(ctxOf([bare(), sized()])).severity).toBe('critical');
    const many = [bare(), bare(), bare(), ...Array.from({ length: 30 }, sized)];
    expect(unestimatedStoriesCheck.evaluate(ctxOf(many)).severity).toBe('critical');
  });

  it('ignores non-stories', () => {
    const r = unestimatedStoriesCheck.evaluate(
      ctxOf([anIssue({ type: 'bug', storyPoints: null })]),
    );
    expect(r.metrics).toEqual({ unestimated: 0, stories: 0 });
  });
});
