import { computed, inject, Injectable, resource, signal } from '@angular/core';
import {
  buildHealthReport,
  buildTrends,
  HealthConfig,
  ImportSnapshot,
  primarySprint,
  SprintHealthReport,
  TrendSeries,
} from '../domain';
import {
  FieldCandidates,
  FieldMapping,
  findFieldCandidates,
  parseJiraExport,
  ParseResult,
} from '../import';
import { AppDataRepository } from './app-data.repository';
import { CLOCK, ID_GENERATOR } from './clock';
import { HealthConfigRepository } from './health-config.repository';
import { JiraParser, ParseOptions } from './jira-parser';
import { SnapshotRepository } from './snapshot.repository';

export interface ImportFile {
  readonly fileName: string;
  readonly content: string;
}

/** What the import screen shows before the user confirms: the parse plus the suggested sprint. */
export interface ImportPreview extends ParseResult {
  /** The sprint most issues belong to; the default for the snapshot's sprint. */
  readonly suggestedSprint: string | null;
}

export interface SnapshotReport {
  readonly snapshot: ImportSnapshot;
  readonly report: SprintHealthReport;
}

/**
 * App-wide state over IndexedDB: the snapshot list, the health config, and use cases that combine
 * parsing, storage and domain rules. Screen-specific loads (one report, trends) are plain async methods
 * that features wrap in their own `resource()`, keyed by route inputs.
 */
@Injectable({ providedIn: 'root' })
export class SnapshotStore {
  private readonly snapshotRepo = inject(SnapshotRepository);
  private readonly configRepo = inject(HealthConfigRepository);
  private readonly appData = inject(AppDataRepository);
  private readonly clock = inject(CLOCK);
  private readonly newId = inject(ID_GENERATOR);
  private readonly parser = inject(JiraParser);

  /** Bumped by `clearAll`: an import parsed before the clear must not be saved after it. */
  private generation = 0;

  /** Bumped after every write so list/config resources reload. */
  private readonly revision = signal(0);

  /**
   * Changes after every write (import, delete, config save/reset, clear all). Screens that load
   * through `loadReport` / `loadTrends` can key their resource on it to reload.
   */
  readonly version = this.revision.asReadonly();

  readonly snapshots = resource({
    params: () => ({ revision: this.revision() }),
    loader: () => this.snapshotRepo.list(),
  });

  readonly config = resource({
    params: () => ({ revision: this.revision() }),
    loader: () => this.configRepo.get(),
  });

  /** Newest import, or null when there is none (or the list is loading or failed to load). */
  readonly latest = computed(() =>
    this.snapshots.hasValue() ? (this.snapshots.value()[0] ?? null) : null,
  );

  /**
   * Parse without saving: the import screen previews this before the user confirms.
   * Throws `ImportError` on an unusable file. Runs on the main thread whatever the file size; prefer
   * `loadPreview`, which moves big files to a worker.
   */
  preview(file: ImportFile, mapping?: Partial<FieldMapping>): ImportPreview {
    const parsed = parseJiraExport(file, mapping);
    return { ...parsed, suggestedSprint: primarySprint(parsed.issues) };
  }

  /**
   * `preview`, parsed in a Web Worker for big files. Rejects with `ImportError` on an unusable file,
   * with an `AbortError` when `options.signal` aborts.
   */
  async loadPreview(
    file: ImportFile,
    mapping?: Partial<FieldMapping>,
    options?: ParseOptions,
  ): Promise<ImportPreview> {
    const parsed = await this.parser.parse(file, mapping, options);
    return { ...parsed, suggestedSprint: primarySprint(parsed.issues) };
  }

  /**
   * Fields of this file that could hold story points / sprints, for the field mapping. Independent
   * of the mapping, so the import screen computes it once per file. Never throws. Main thread; prefer
   * `loadFieldCandidates` for big files.
   */
  fieldCandidates(file: ImportFile): FieldCandidates {
    return findFieldCandidates(file);
  }

  /**
   * `fieldCandidates`, scanned in a Web Worker for big files. Never rejects for a bad file; rejects with
   * an `AbortError` when `options.signal` aborts.
   */
  loadFieldCandidates(file: ImportFile, options?: ParseOptions): Promise<FieldCandidates> {
    return this.parser.fieldCandidates(file, options);
  }

  /**
   * Parse, store, and return the new snapshot. `sprintName` undefined = the suggested sprint,
   * null = the whole export. Rejects with `ImportError` on an unusable file. Big files are parsed
   * in a Web Worker. Rejects, saving nothing, when `clearAll` ran while the file was being parsed.
   */
  async importFile(
    file: ImportFile,
    sprintName?: string | null,
    mapping?: Partial<FieldMapping>,
  ): Promise<ImportSnapshot> {
    const generation = this.generation;
    const parsed = await this.parser.parse(file, mapping);
    if (generation !== this.generation) {
      throw new Error('The import was cancelled because all data was cleared.');
    }
    const snapshot: ImportSnapshot = {
      id: this.newId(),
      importedAt: this.clock().toISOString(),
      fileName: file.fileName,
      format: parsed.format,
      sprintName: sprintName === undefined ? primarySprint(parsed.issues) : sprintName,
      issues: parsed.issues,
      warnings: parsed.warnings,
    };
    await this.snapshotRepo.save(snapshot);
    this.revision.update((r) => r + 1);
    return snapshot;
  }

  async loadReport(snapshotId: string): Promise<SnapshotReport | undefined> {
    const [snapshot, config] = await Promise.all([
      this.snapshotRepo.get(snapshotId),
      this.configRepo.get(),
    ]);
    return snapshot && { snapshot, report: buildHealthReport(snapshot, config) };
  }

  async loadTrends(): Promise<TrendSeries[]> {
    const metas = await this.snapshotRepo.list();
    const [snapshots, config] = await Promise.all([
      this.snapshotRepo.getMany(metas.map((m) => m.id)),
      this.configRepo.get(),
    ]);
    return buildTrends(snapshots, config);
  }

  async delete(snapshotId: string): Promise<void> {
    await this.snapshotRepo.delete(snapshotId);
    this.revision.update((r) => r + 1);
  }

  async saveConfig(config: HealthConfig): Promise<void> {
    await this.configRepo.save(config);
    this.revision.update((r) => r + 1);
  }

  /** Back to `DEFAULT_HEALTH_CONFIG`. */
  async resetConfig(): Promise<void> {
    await this.configRepo.reset();
    this.revision.update((r) => r + 1);
  }

  /** Deletes every import and the saved rule settings. */
  async clearAll(): Promise<void> {
    this.generation++;
    await this.appData.clearAll();
    this.revision.update((r) => r + 1);
  }
}
