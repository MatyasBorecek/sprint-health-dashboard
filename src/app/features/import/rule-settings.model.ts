import { AbstractControl, ValidationErrors } from '@angular/forms';
import { HealthConfig } from '../../domain';

export type ApprovalMode = HealthConfig['approval']['mode'];

/** Flat form value of the rule settings; lists are edited as comma-separated text. */
export interface RuleSettingsFormValue {
  readonly approvalMode: ApprovalMode;
  readonly unapprovedStatuses: string;
  readonly approvedLabels: string;
  readonly rootCausePrefix: string;
  readonly knownCauses: string;
  readonly debtLabels: string;
  readonly testSubtaskPattern: string;
}

/** "a, b,,c " → ['a', 'b', 'c']: trimmed, empties dropped, first spelling of a case-insensitive duplicate kept. */
export function parseList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(',')) {
    const value = part.trim();
    if (value !== '' && !seen.has(value.toLowerCase())) {
      seen.add(value.toLowerCase());
      out.push(value);
    }
  }
  return out;
}

export function formatList(values: readonly string[]): string {
  return values.join(', ');
}

/** Same flags as the test-debt check (case-insensitive), so "valid here" means "usable there". */
export function isValidRegex(pattern: string): boolean {
  try {
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

export function regexValidator(control: AbstractControl<string>): ValidationErrors | null {
  return isValidRegex(control.value) ? null : { regex: true };
}

/** Like `Validators.required`, but whitespace alone does not count. */
export function requiredText(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() === '' ? { required: true } : null;
}

export function toFormValue(config: HealthConfig): RuleSettingsFormValue {
  return {
    approvalMode: config.approval.mode,
    unapprovedStatuses: formatList(config.approval.unapprovedStatuses),
    approvedLabels: formatList(config.approval.approvedLabels),
    rootCausePrefix: config.rootCause.labelPrefix,
    knownCauses: formatList(config.rootCause.knownCauses),
    debtLabels: formatList(config.testDebt.debtLabels),
    testSubtaskPattern: config.testDebt.testSubtaskPattern,
  };
}

export function toHealthConfig(value: RuleSettingsFormValue): HealthConfig {
  return {
    approval: {
      mode: value.approvalMode,
      unapprovedStatuses: parseList(value.unapprovedStatuses),
      approvedLabels: parseList(value.approvedLabels),
    },
    rootCause: {
      labelPrefix: value.rootCausePrefix.trim(),
      knownCauses: parseList(value.knownCauses),
    },
    testDebt: {
      debtLabels: parseList(value.debtLabels),
      testSubtaskPattern: value.testSubtaskPattern.trim(),
    },
  };
}
