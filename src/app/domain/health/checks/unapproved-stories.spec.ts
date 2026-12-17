import { anIssue } from '../../../../testing/issue.builder';
import { DEFAULT_HEALTH_CONFIG, HealthConfig } from '../../model';
import { ctxOf } from './check-test-helpers';
import { unapprovedStoriesCheck } from './unapproved-stories';

const draft = () => anIssue({ status: 'Draft' });
const approved = () => anIssue({ status: 'Ready' });

describe('unapproved-stories', () => {
  it('is ok with no unapproved stories', () => {
    const r = unapprovedStoriesCheck.evaluate(ctxOf([approved(), approved()]));
    expect(r.severity).toBe('ok');
    expect(r.findings).toEqual([]);
  });

  it('warns for 1 of many', () => {
    const issues = [draft(), ...Array.from({ length: 9 }, approved)];
    const r = unapprovedStoriesCheck.evaluate(ctxOf(issues));
    expect(r.severity).toBe('warning');
    expect(r.metrics).toEqual({ unapproved: 1, stories: 10 });
    expect(r.summary).toBe('1 of 10 stories are not approved');
  });

  it('is critical above 20 percent even with 1-2 stories', () => {
    expect(unapprovedStoriesCheck.evaluate(ctxOf([draft(), approved()])).severity).toBe('critical');
  });

  it('is critical from 3 unapproved', () => {
    const issues = [draft(), draft(), draft(), ...Array.from({ length: 30 }, approved)];
    expect(unapprovedStoriesCheck.evaluate(ctxOf(issues)).severity).toBe('critical');
  });

  it('stays warning at exactly 20 percent with 2 unapproved', () => {
    const issues = [draft(), draft(), ...Array.from({ length: 8 }, approved)];
    expect(unapprovedStoriesCheck.evaluate(ctxOf(issues)).severity).toBe('warning');
  });

  it('ignores non-stories and matches statuses case-insensitively', () => {
    const issues = [anIssue({ type: 'bug', status: 'Draft' }), anIssue({ status: 'draft' })];
    const r = unapprovedStoriesCheck.evaluate(ctxOf(issues));
    expect(r.metrics).toEqual({ unapproved: 1, stories: 1 });
  });

  it('creates one finding per unapproved story', () => {
    const a = draft();
    const b = draft();
    const r = unapprovedStoriesCheck.evaluate(
      ctxOf([a, b, ...Array.from({ length: 20 }, approved)]),
    );
    expect(r.findings.map((f) => f.issueKey)).toEqual([a.key, b.key]);
    expect(r.findings[0].checkId).toBe('unapproved-stories');
    expect(r.findings[0].message).toContain('Draft');
  });

  it('supports label mode', () => {
    const config: HealthConfig = {
      ...DEFAULT_HEALTH_CONFIG,
      approval: { ...DEFAULT_HEALTH_CONFIG.approval, mode: 'label', approvedLabels: ['Approved'] },
    };
    const ok = anIssue({ labels: ['APPROVED'] });
    const bad = anIssue({ labels: ['other'] });
    const r = unapprovedStoriesCheck.evaluate(ctxOf([ok, bad], config));
    expect(r.metrics).toEqual({ unapproved: 1, stories: 2 });
    expect(r.findings[0].issueKey).toBe(bad.key);
  });
});
