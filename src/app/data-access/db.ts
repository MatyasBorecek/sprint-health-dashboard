import { InjectionToken } from '@angular/core';
import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { HealthConfig, Issue, SnapshotMeta } from '../domain/model';

export const DB_NAME = 'sprint-health';
export const DB_VERSION = 1;
export const HEALTH_CONFIG_KEY = 'health-config';

export interface SnapshotIssuesRecord {
  readonly id: string;
  readonly issues: readonly Issue[];
}

export interface SprintHealthDb extends DBSchema {
  'snapshot-meta': {
    key: string;
    value: SnapshotMeta;
    indexes: { importedAt: string };
  };
  'snapshot-issues': {
    key: string;
    value: SnapshotIssuesRecord;
  };
  settings: {
    key: string;
    value: HealthConfig;
  };
}

export type AppDb = IDBPDatabase<SprintHealthDb>;

export function openAppDb(name: string = DB_NAME): Promise<AppDb> {
  return openDB<SprintHealthDb>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      switch (oldVersion) {
        case 0: {
          const meta = db.createObjectStore('snapshot-meta', { keyPath: 'id' });
          meta.createIndex('importedAt', 'importedAt');
          db.createObjectStore('snapshot-issues', { keyPath: 'id' });
          db.createObjectStore('settings');
        }
        // Later versions: add `case 1:` etc. WITHOUT a break so older DBs run every step.
      }
    },
  });
}

/** Lazy: the DB opens on first `await inject(APP_DB)`. Tests override with their own name. */
export const APP_DB = new InjectionToken<Promise<AppDb>>('APP_DB', {
  providedIn: 'root',
  factory: () => openAppDb(),
});
