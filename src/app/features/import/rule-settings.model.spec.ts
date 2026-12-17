import { FormControl } from '@angular/forms';
import { DEFAULT_HEALTH_CONFIG } from '../../domain';
import {
  formatList,
  isValidRegex,
  parseList,
  regexValidator,
  requiredText,
  toFormValue,
  toHealthConfig,
} from './rule-settings.model';

describe('parseList', () => {
  it('returns an empty list for empty or blank text', () => {
    expect(parseList('')).toEqual([]);
    expect(parseList(' , ,')).toEqual([]);
  });

  it('trims items and drops empty ones', () => {
    expect(parseList(' Draft ,, Open ')).toEqual(['Draft', 'Open']);
  });

  it('keeps the first spelling of a case-insensitive duplicate', () => {
    expect(parseList('Open, open, OPEN, Draft')).toEqual(['Open', 'Draft']);
  });
});

describe('formatList', () => {
  it('joins with a comma and a space', () => {
    expect(formatList(['a', 'b'])).toBe('a, b');
    expect(formatList([])).toBe('');
  });
});

describe('isValidRegex', () => {
  it('accepts a valid pattern, including the default one', () => {
    expect(isValidRegex(DEFAULT_HEALTH_CONFIG.testDebt.testSubtaskPattern)).toBe(true);
    expect(isValidRegex('^qa$')).toBe(true);
  });

  it('rejects an unbalanced pattern', () => {
    expect(isValidRegex('(tests')).toBe(false);
    expect(isValidRegex('[')).toBe(false);
  });
});

describe('regexValidator', () => {
  it('flags an invalid pattern with a regex error', () => {
    expect(regexValidator(new FormControl('(', { nonNullable: true }))).toEqual({ regex: true });
  });

  it('passes a valid pattern', () => {
    expect(regexValidator(new FormControl('tests?', { nonNullable: true }))).toBeNull();
  });
});

describe('requiredText', () => {
  it('flags empty and whitespace-only text', () => {
    expect(requiredText(new FormControl('', { nonNullable: true }))).toEqual({ required: true });
    expect(requiredText(new FormControl('  ', { nonNullable: true }))).toEqual({ required: true });
  });

  it('passes text with content', () => {
    expect(requiredText(new FormControl('rc:', { nonNullable: true }))).toBeNull();
  });
});

describe('toFormValue / toHealthConfig', () => {
  it('round-trips the default config', () => {
    expect(toHealthConfig(toFormValue(DEFAULT_HEALTH_CONFIG))).toEqual(DEFAULT_HEALTH_CONFIG);
  });

  it('shows lists as comma-separated text', () => {
    expect(toFormValue(DEFAULT_HEALTH_CONFIG).unapprovedStatuses).toBe(
      'Draft, Analysis, Waiting for Approval, Open',
    );
  });

  it('builds a config from edited text, trimming the prefix and the pattern', () => {
    const config = toHealthConfig({
      approvalMode: 'label',
      unapprovedStatuses: '',
      approvedLabels: 'approved, ready',
      rootCausePrefix: ' rc: ',
      knownCauses: 'spec,code',
      debtLabels: 'no-tests',
      testSubtaskPattern: ' ^test ',
    });

    expect(config).toEqual({
      approval: { mode: 'label', unapprovedStatuses: [], approvedLabels: ['approved', 'ready'] },
      rootCause: { labelPrefix: 'rc:', knownCauses: ['spec', 'code'] },
      testDebt: { debtLabels: ['no-tests'], testSubtaskPattern: '^test' },
    });
  });
});
