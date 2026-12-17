import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import { Subject, switchMap } from 'rxjs';
import { readAsText } from './read-file';

/**
 * Drop zone around a native file input: the input keeps keyboard and screen reader access, dropping
 * is a shortcut for mouse users. Emits the read result of the latest file (an older read is dropped).
 */
@Component({
  selector: 'app-file-drop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label for="export-file">Jira export (.json or .csv)</label>
    <input
      id="export-file"
      type="file"
      accept=".json,.csv,application/json,text/csv"
      aria-describedby="export-file-hint"
      (change)="onChange($event)"
    />
    <p id="export-file-hint" class="hint">
      Choose a file or drop it here. Files stay in your browser.
    </p>
  `,
  host: {
    class: 'drop-zone',
    '[class.is-dragging]': 'dragging()',
    '(dragover)': 'onDragOver($event)',
    '(dragleave)': 'onDragLeave($event)',
    '(drop)': 'onDrop($event)',
  },
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-8) var(--space-6);
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius);
      background: color-mix(in srgb, var(--surface) 85%, transparent);
      transition:
        border-color 0.2s,
        background 0.2s;
    }
    :host(:hover),
    :host(:focus-within) {
      border-color: var(--text-muted);
    }
    :host(.is-dragging) {
      border-style: solid;
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 8%, var(--surface));
    }
    .hint {
      color: var(--text-muted);
      margin: 0;
    }
  `,
})
export class FileDrop {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly chosen = new Subject<File>();

  protected readonly dragging = signal(false);

  readonly fileRead = outputFromObservable(this.chosen.pipe(switchMap((f) => readAsText(f))));

  protected onChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Clear so choosing the same file again (e.g. after fixing it) fires `change` again.
    input.value = '';
    if (file) {
      this.chosen.next(file);
    }
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    // Moving between child elements fires dragleave too; only leaving the zone counts.
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) {
      this.dragging.set(false);
    }
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.chosen.next(file);
    }
  }
}
