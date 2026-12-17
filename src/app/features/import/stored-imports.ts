import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SnapshotStore } from '../../data-access';
import { SnapshotMeta } from '../../domain';

interface Status {
  readonly kind: 'ok' | 'error';
  readonly message: string;
}

/** Stored imports with delete, and "clear all data" behind an inline confirmation. */
@Component({
  selector: 'app-stored-imports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe],
  templateUrl: './stored-imports.html',
  styleUrl: './stored-imports.scss',
})
export class StoredImports {
  private readonly store = inject(SnapshotStore);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly clearButton = viewChild<ElementRef<HTMLButtonElement>>('clearButton');
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');

  /** All imports and rule settings were deleted. */
  readonly cleared = output<void>();

  protected readonly snapshots = this.store.snapshots;
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);
  protected readonly status = signal<Status | null>(null);

  protected label(meta: SnapshotMeta): string {
    return meta.sprintName ?? meta.fileName;
  }

  protected async remove(meta: SnapshotMeta): Promise<void> {
    const deleted = await this.run(
      () => this.store.delete(meta.id),
      `Deleted import ${this.label(meta)}.`,
    );
    if (deleted) {
      // The focused button is gone with its row; keep focus in the section.
      this.heading().nativeElement.focus();
    }
  }

  protected askToClear(): void {
    this.status.set(null);
    this.confirming.set(true);
    // Cancel is the safe default for a destructive confirmation.
    this.focusAfterRender(() => this.cancelButton());
  }

  protected cancelClear(): void {
    this.confirming.set(false);
    this.focusAfterRender(() => this.clearButton());
  }

  protected async clearAll(): Promise<void> {
    const cleared = await this.run(
      () => this.store.clearAll(),
      'All imports and rule settings were deleted.',
    );
    if (cleared) {
      this.cleared.emit();
      this.confirming.set(false);
      this.focusAfterRender(() => this.clearButton());
    }
  }

  /** Buttons stay focusable while busy (aria-disabled), so a second click is ignored here. */
  private async run(action: () => Promise<void>, done: string): Promise<boolean> {
    if (this.busy()) {
      return false;
    }
    this.busy.set(true);
    try {
      await action();
      this.status.set({ kind: 'ok', message: done });
      return true;
    } catch {
      this.status.set({ kind: 'error', message: 'The data could not be deleted. Try again.' });
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private focusAfterRender(target: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => target()?.nativeElement.focus(), { injector: this.injector });
  }
}
