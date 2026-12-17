import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Severity } from '../../domain';

const LABELS: Record<Severity, string> = { ok: 'OK', warning: 'Warning', critical: 'Critical' };

/** Severity as colour and text (never colour alone). */
@Component({
  selector: 'app-severity-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ label() }}`,
  host: {
    class: 'severity-badge',
    '[class.is-ok]': "severity() === 'ok'",
    '[class.is-warning]': "severity() === 'warning'",
    '[class.is-critical]': "severity() === 'critical'",
  },
  styles: `
    :host {
      display: inline-block;
      padding: 0.1rem 0.5rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      border: 1px solid currentColor;
    }
    :host(.is-ok) {
      color: var(--sev-ok);
    }
    :host(.is-warning) {
      color: var(--sev-warning);
    }
    :host(.is-critical) {
      color: var(--sev-critical);
    }
  `,
})
export class SeverityBadge {
  readonly severity = input.required<Severity>();
  protected readonly label = computed(() => LABELS[this.severity()]);
}
