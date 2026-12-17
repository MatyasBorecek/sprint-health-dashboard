import { Injectable, inject } from '@angular/core';
import { APP_DB } from './db';

/** Operations over the whole local database rather than one kind of record. */
@Injectable({ providedIn: 'root' })
export class AppDataRepository {
  private readonly db = inject(APP_DB);

  /** Removes every import and the saved rule settings in one transaction: all or nothing. */
  async clearAll(): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(['snapshot-meta', 'snapshot-issues', 'settings'], 'readwrite');
    await Promise.all([
      tx.objectStore('snapshot-meta').clear(),
      tx.objectStore('snapshot-issues').clear(),
      tx.objectStore('settings').clear(),
      tx.done,
    ]);
  }
}
