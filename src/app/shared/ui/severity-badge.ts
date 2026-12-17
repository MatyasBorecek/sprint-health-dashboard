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
      --tone: var(--text-muted);
      display: inline-flex;
      align-items: center;
      gap: 0.45em;
      padding: 0.2rem 0.6rem;
      border: 1px solid color-mix(in srgb, var(--tone) 45%, transparent);
      border-radius: var(--radius);
      background: color-mix(in srgb, var(--tone) 12%, transparent);
      color: var(--tone);
      font-family: var(--font-mono);
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      line-height: 1.4;
      text-transform: uppercase;
      white-space: nowrap;
    }
    :host::before {
      content: '';
      width: 0.5em;
      height: 0.5em;
      background: currentColor;
    }
    :host(.is-ok) {
      --tone: var(--sev-ok);
    }
    :host(.is-warning) {
      --tone: var(--sev-warning);
    }
    :host(.is-critical) {
      --tone: var(--sev-critical);
    }
    :host(.is-critical)::before {
      animation: pulse 1.6s ease-in-out 3;
    }
    @keyframes pulse {
      50% {
        opacity: 0.25;
      }
    }
  `,
})
export class SeverityBadge {
  readonly severity = input.required<Severity>();
  protected readonly label = computed(() => LABELS[this.severity()]);
}
