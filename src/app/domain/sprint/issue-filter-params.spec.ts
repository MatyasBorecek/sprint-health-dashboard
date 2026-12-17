import { EMPTY_ISSUE_FILTER } from './issue-filter';
import { issueFilterFromParams, issueFilterToParams } from './issue-filter-params';

const CHECK_IDS = ['test-debt', 'carry-over'];

describe('issueFilterFromParams', () => {
  it('returns the empty filter when no params are set', () => {
    expect(issueFilterFromParams({}, CHECK_IDS)).toEqual(EMPTY_ISSUE_FILTER);
  });

  it('reads q, type, severity and check', () => {
    expect(
      issueFilterFromParams(
        { q: 'login', type: 'bug', severity: 'critical', check: 'test-debt' },
        CHECK_IDS,
      ),
    ).toEqual({ text: 'login', type: 'bug', severity: 'critical', check: 'test-debt' });
  });

  it('keeps the text as typed so a trailing space survives the round trip', () => {
    expect(issueFilterFromParams({ q: 'login ' }, CHECK_IDS).text).toBe('login ');
  });

  it('drops values it does not know instead of failing', () => {
    expect(
      issueFilterFromParams(
        { type: 'feature', severity: 'fatal', check: 'no-such-check' },
        CHECK_IDS,
      ),
    ).toEqual(EMPTY_ISSUE_FILTER);
  });

  it('ignores non-string values such as repeated params', () => {
    expect(issueFilterFromParams({ q: ['a', 'b'], type: 42, check: null }, CHECK_IDS)).toEqual(
      EMPTY_ISSUE_FILTER,
    );
  });
});

describe('issueFilterToParams', () => {
  it('writes only the criteria that are set', () => {
    expect(issueFilterToParams({ ...EMPTY_ISSUE_FILTER, type: 'bug' })).toEqual({ type: 'bug' });
  });

  it('writes nothing for the empty filter', () => {
    expect(issueFilterToParams(EMPTY_ISSUE_FILTER)).toEqual({});
  });

  it('round-trips through issueFilterFromParams', () => {
    const filter = {
      text: 'pay',
      type: 'story',
      severity: 'warning',
      check: 'carry-over',
    } as const;
    expect(issueFilterFromParams(issueFilterToParams(filter), CHECK_IDS)).toEqual(filter);
  });

  it('treats whitespace-only text as unset', () => {
    expect(issueFilterToParams({ ...EMPTY_ISSUE_FILTER, text: '  ' })).toEqual({});
  });
});
