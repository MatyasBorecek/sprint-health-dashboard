import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { map } from 'rxjs';
import { ImportFile, ImportPreview, SnapshotStore } from '../../data-access';
import { AUTOMATIC_MAPPING, toFieldMapping } from './field-mapping.model';
import { FileDrop } from './file-drop';
import { FileReadResult } from './read-file';
import { RuleSettings } from './rule-settings';
import { StoredImports } from './stored-imports';

const SAMPLE_URL = 'samples/sprint-export.json';

type Parsed = { readonly preview: ImportPreview } | { readonly error: string };

@Component({
  selector: 'app-import-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FileDrop, StoredImports, RuleSettings],
  templateUrl: './import-page.html',
  styleUrl: './import-page.scss',
})
export class ImportPage {
  private readonly store = inject(SnapshotStore);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly form = this.fb.nonNullable.group({ sprint: '' });
  protected readonly mappingForm = this.fb.nonNullable.group({ ...AUTOMATIC_MAPPING });

  private readonly mapping = toSignal(
    this.mappingForm.valueChanges.pipe(map(() => toFieldMapping(this.mappingForm.getRawValue()))),
    { initialValue: {} },
  );

  protected readonly file = signal<ImportFile | null>(null);
  private readonly readError = signal<string | null>(null);
  /** A failed save is stale once the file or the mapping changes. */
  private readonly saveError = linkedSignal<unknown, string | null>({
    source: () => [this.file(), this.mapping()],
    computation: () => null,
  });
  protected readonly busy = signal(false);

  /** Bumped by every file choice; a sample fetch that finishes after a newer choice is dropped. */
  private choice = 0;

  /** Mapping-independent, so computed once per file rather than on every mapping change. */
  protected readonly fieldCandidates = computed(() => {
    const file = this.file();
    return file ? this.store.fieldCandidates(file) : { storyPoints: [], sprint: [] };
  });

  /** Re-parsed whenever the file or the field mapping changes. */
  private readonly parsed = computed<Parsed | null>(() => {
    const file = this.file();
    if (!file) {
      return null;
    }
    try {
      return { preview: this.store.preview(file, this.mapping()) };
    } catch (e) {
      return { error: messageOf(e) };
    }
  });

  protected readonly preview = computed(() => {
    const parsed = this.parsed();
    return parsed && 'preview' in parsed ? parsed.preview : null;
  });

  protected readonly error = computed(() => {
    const parsed = this.parsed();
    return (
      this.saveError() ?? this.readError() ?? (parsed && 'error' in parsed ? parsed.error : null)
    );
  });

  /** How many issues the current mapping finds a value for; feedback while picking fields. */
  protected readonly mappingStats = computed(() => {
    const issues = this.preview()?.issues ?? [];
    return {
      total: issues.length,
      withPoints: issues.filter((i) => i.storyPoints !== null).length,
      withSprint: issues.filter((i) => i.sprints.length > 0).length,
    };
  });

  private readonly suggestedSprint = computed(() => this.preview()?.suggestedSprint ?? null);

  constructor() {
    // A new file or a different sprint field changes the suggestion; copy it into the (non-signal) form.
    effect(() => {
      this.file();
      const suggested = this.suggestedSprint();
      untracked(() => this.form.setValue({ sprint: suggested ?? '' }));
    });
  }

  protected onFileRead(result: FileReadResult): void {
    this.choice += 1;
    this.apply(result);
  }

  protected async loadSample(): Promise<void> {
    const choice = ++this.choice;
    let result: FileReadResult;
    try {
      const response = await fetch(SAMPLE_URL);
      if (!response.ok) {
        throw new Error(`Sample data could not be loaded (HTTP ${response.status}).`);
      }
      const content = await response.text();
      result = { kind: 'ok', file: { fileName: 'sprint-export.json', content } };
    } catch (e) {
      result = { kind: 'error', message: messageOf(e) };
    }
    if (choice === this.choice) {
      this.apply(result);
    }
  }

  private apply(result: FileReadResult): void {
    this.saveError.set(null);
    this.mappingForm.reset({ ...AUTOMATIC_MAPPING });
    if (result.kind === 'ok') {
      this.readError.set(null);
      this.file.set(result.file);
    } else {
      this.file.set(null);
      this.readError.set(result.message);
    }
  }

  protected async save(): Promise<void> {
    const file = this.file();
    // The button stays focusable while busy (aria-disabled), so a second submit is ignored here.
    if (!file || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.saveError.set(null);
    try {
      const snapshot = await this.store.importFile(
        file,
        this.form.controls.sprint.value || null,
        this.mapping(),
      );
      await this.router.navigate(['/sprints', snapshot.id]);
    } catch (e) {
      this.saveError.set(messageOf(e));
    } finally {
      this.busy.set(false);
    }
  }
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'The import failed.';
}
