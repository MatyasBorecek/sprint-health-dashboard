import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ImportFile, SnapshotStore } from '../../data-access';

type Preview = ReturnType<SnapshotStore['preview']>;

const SAMPLE_URL = 'samples/sprint-export.json';

@Component({
  selector: 'app-import-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, DatePipe],
  templateUrl: './import-page.html',
  styleUrl: './import-page.scss',
})
export class ImportPage {
  private readonly store = inject(SnapshotStore);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly form = this.fb.nonNullable.group({ sprint: '' });

  private readonly file = signal<ImportFile | null>(null);
  protected readonly preview = signal<Preview | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly dragging = signal(false);

  protected readonly snapshots = this.store.snapshots;
  protected readonly canSave = computed(() => this.preview() !== null && !this.busy());

  protected async onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0];
    if (chosen) {
      await this.readFile(chosen);
    }
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragging.set(false);
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) {
      await this.readFile(dropped);
    }
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected async loadSample(): Promise<void> {
    this.reset();
    try {
      const response = await fetch(SAMPLE_URL);
      if (!response.ok) {
        throw new Error(`Sample data could not be loaded (HTTP ${response.status}).`);
      }
      this.setContent({ fileName: 'sprint-export.json', content: await response.text() });
    } catch (e) {
      this.error.set(messageOf(e));
    }
  }

  protected async save(): Promise<void> {
    const file = this.file();
    if (!file) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const snapshot = await this.store.importFile(file, this.form.controls.sprint.value || null);
      await this.router.navigate(['/sprints', snapshot.id]);
    } catch (e) {
      this.error.set(messageOf(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(id: string): Promise<void> {
    await this.store.delete(id);
  }

  private async readFile(file: File): Promise<void> {
    this.reset();
    try {
      this.setContent({ fileName: file.name, content: await file.text() });
    } catch (e) {
      this.error.set(messageOf(e));
    }
  }

  private setContent(file: ImportFile): void {
    try {
      const preview = this.store.preview(file);
      this.file.set(file);
      this.preview.set(preview);
      this.form.setValue({ sprint: preview.suggestedSprint ?? '' });
    } catch (e) {
      this.error.set(messageOf(e));
    }
  }

  private reset(): void {
    this.file.set(null);
    this.preview.set(null);
    this.error.set(null);
  }
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'The import failed.';
}
