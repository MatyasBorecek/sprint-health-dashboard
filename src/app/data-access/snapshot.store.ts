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
import { parseJiraExport, ParseResult } from '../import';
import { CLOCK, ID_GENERATOR } from './clock';
import { HealthConfigRepository } from './health-config.repository';
import { SnapshotRepository } from './snapshot.repository';

export interface ImportFile {
  readonly fileName: string;
  readonly content: string;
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
  private readonly clock = inject(CLOCK);
  private readonly newId = inject(ID_GENERATOR);

  /** Bumped after every write so list/config resources reload. */
  private readonly revision = signal(0);

  readonly snapshots = resource({
    params: () => ({ revision: this.revision() }),
    loader: () => this.snapshotRepo.list(),
  });

  readonly config = resource({
    params: () => ({ revision: this.revision() }),
    loader: () => this.configRepo.get(),
  });

  /** Newest import, or null when there is none (or the list is still loading). */
  readonly latest = computed(() => this.snapshots.value()?.[0] ?? null);

  /** Parse without saving: the import screen previews this before the user confirms. */
  preview(file: ImportFile): ParseResult & { suggestedSprint: string | null } {
    const parsed = parseJiraExport(file);
    return { ...parsed, suggestedSprint: primarySprint(parsed.issues) };
  }

  /** Parse, store, and return the new snapshot. Throws `ImportError` on an unusable file. */
  async importFile(file: ImportFile, sprintName?: string | null): Promise<ImportSnapshot> {
    const parsed = parseJiraExport(file);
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
}
