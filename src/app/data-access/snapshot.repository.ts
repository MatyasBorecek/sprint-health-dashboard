import { Injectable, inject } from '@angular/core';
import { ImportSnapshot, Issue, SnapshotMeta } from '../domain/model';
import { APP_DB } from './db';

function toSnapshot(meta: SnapshotMeta, issues: readonly Issue[]): ImportSnapshot {
  return {
    id: meta.id,
    importedAt: meta.importedAt,
    fileName: meta.fileName,
    format: meta.format,
    sprintName: meta.sprintName,
    warnings: meta.warnings,
    issues,
  };
}

@Injectable({ providedIn: 'root' })
export class SnapshotRepository {
  private readonly db = inject(APP_DB);

  /** Writes meta and issues atomically. Overwrites a snapshot with the same id. */
  async save(snapshot: ImportSnapshot): Promise<void> {
    const { issues, ...rest } = snapshot;
    const meta: SnapshotMeta = { ...rest, issueCount: issues.length };
    const db = await this.db;
    const tx = db.transaction(['snapshot-meta', 'snapshot-issues'], 'readwrite');
    await Promise.all([
      tx.objectStore('snapshot-meta').put(meta),
      tx.objectStore('snapshot-issues').put({ id: snapshot.id, issues }),
      tx.done,
    ]);
  }

  /** Newest first. Reads only the meta store (never the issues). */
  async list(): Promise<SnapshotMeta[]> {
    const db = await this.db;
    const all = await db.getAllFromIndex('snapshot-meta', 'importedAt');
    return all.reverse();
  }

  async get(id: string): Promise<ImportSnapshot | undefined> {
    const db = await this.db;
    const tx = db.transaction(['snapshot-meta', 'snapshot-issues'], 'readonly');
    const [meta, record] = await Promise.all([
      tx.objectStore('snapshot-meta').get(id),
      tx.objectStore('snapshot-issues').get(id),
      tx.done,
    ]);
    if (!meta || !record) {
      return undefined;
    }
    return toSnapshot(meta, record.issues);
  }

  /**
   * For trends: loads the given snapshots (full, with issues) in one transaction.
   * Result is oldest first (chart order); unknown ids are skipped.
   */
  async getMany(ids: readonly string[]): Promise<ImportSnapshot[]> {
    const db = await this.db;
    const tx = db.transaction(['snapshot-meta', 'snapshot-issues'], 'readonly');
    const metas = tx.objectStore('snapshot-meta');
    const issues = tx.objectStore('snapshot-issues');
    const rows = await Promise.all(
      ids.map(async (id) => [await metas.get(id), await issues.get(id)] as const),
    );
    await tx.done;
    const result: ImportSnapshot[] = [];
    for (const [meta, record] of rows) {
      if (meta && record) {
        result.push(toSnapshot(meta, record.issues));
      }
    }
    return result.sort((a, b) => a.importedAt.localeCompare(b.importedAt));
  }

  async delete(id: string): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(['snapshot-meta', 'snapshot-issues'], 'readwrite');
    await Promise.all([
      tx.objectStore('snapshot-meta').delete(id),
      tx.objectStore('snapshot-issues').delete(id),
      tx.done,
    ]);
  }

  async clear(): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(['snapshot-meta', 'snapshot-issues'], 'readwrite');
    await Promise.all([
      tx.objectStore('snapshot-meta').clear(),
      tx.objectStore('snapshot-issues').clear(),
      tx.done,
    ]);
  }
}
