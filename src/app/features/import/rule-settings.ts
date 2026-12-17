import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  Injector,
  resource,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { SnapshotStore } from '../../data-access';
import { DEFAULT_HEALTH_CONFIG, HealthConfig } from '../../domain';
import { SeverityBadge } from '../../shared/ui';
import {
  ApprovalMode,
  regexValidator,
  requiredText,
  toFormValue,
  toHealthConfig,
} from './rule-settings.model';

interface Status {
  readonly kind: 'ok' | 'error';
  readonly message: string;
}

/** Edits the health rules; every report (sprint, ticket, trends) is computed with the saved ones. */
@Component({
  selector: 'app-rule-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SeverityBadge],
  templateUrl: './rule-settings.html',
  styleUrl: './rule-settings.scss',
})
export class RuleSettings {
  private readonly store = inject(SnapshotStore);
  private readonly fb = inject(FormBuilder);
  private readonly injector = inject(Injector);
  private readonly formElement = viewChild.required<ElementRef<HTMLFormElement>>('rulesForm');

  protected readonly form = this.fb.nonNullable.group({
    approvalMode: this.fb.nonNullable.control<ApprovalMode>('status'),
    unapprovedStatuses: '',
    approvedLabels: '',
    rootCausePrefix: ['', requiredText],
    knownCauses: '',
    debtLabels: '',
    testSubtaskPattern: ['', [requiredText, regexValidator]],
  });

  protected readonly busy = signal(false);
  protected readonly status = signal<Status | null>(null);

  /** The latest import's report, reloaded after every write, so a saved rule shows its effect. */
  protected readonly latestReport = resource({
    params: () => {
      const latest = this.store.latest();
      return latest ? { id: latest.id, version: this.store.version() } : undefined;
    },
    loader: ({ params }) => this.store.loadReport(params.id),
  });

  /** JSON of the config last copied into the form; a reload with equal content keeps edits. */
  private loaded: string | null = null;

  constructor() {
    // Syncs the stored config into the (non-signal) form whenever it really changes.
    effect(() => {
      const config = this.store.config.hasValue() ? this.store.config.value() : undefined;
      if (config) {
        // Untracked: resetting the form reads its own signal-backed state.
        untracked(() => this.load(config));
      }
    });
  }

  protected async save(): Promise<void> {
    if (this.busy()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.status.set({ kind: 'error', message: 'Fix the highlighted fields, then save again.' });
      // aria-invalid follows `touched`, so look for it once the template has re-rendered.
      afterNextRender(
        () =>
          this.formElement()
            .nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }
    await this.run(
      () => this.store.saveConfig(toHealthConfig(this.form.getRawValue())),
      'Rules saved. Reports now use them.',
    );
  }

  protected async resetToDefaults(): Promise<void> {
    await this.run(async () => {
      await this.store.resetConfig();
      // The reloaded config may equal what was loaded before, which keeps unsaved edits; drop them.
      this.load(DEFAULT_HEALTH_CONFIG, { force: true });
    }, 'Rules reset to defaults.');
  }

  /**
   * After "clear all data" the stored rules are the defaults again. Drops unsaved edits too, which
   * the config sync keeps when the stored rules already were the defaults.
   */
  showDefaults(): void {
    this.load(DEFAULT_HEALTH_CONFIG, { force: true });
    this.status.set(null);
  }

  /** Buttons stay focusable while busy (aria-disabled), so a second click is ignored here. */
  private async run(action: () => Promise<void>, done: string): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.status.set(null);
    try {
      await action();
      this.status.set({ kind: 'ok', message: done });
    } catch {
      this.status.set({ kind: 'error', message: 'The rules could not be saved. Try again.' });
    } finally {
      this.busy.set(false);
    }
  }

  private load(config: HealthConfig, { force = false } = {}): void {
    const json = JSON.stringify(config);
    if (force || json !== this.loaded) {
      this.loaded = json;
      this.form.reset(toFormValue(config));
    }
  }
}
