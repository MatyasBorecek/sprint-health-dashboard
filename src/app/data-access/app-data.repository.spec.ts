import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { deleteDB } from 'idb';
import { DEFAULT_HEALTH_CONFIG, ImportSnapshot } from '../domain/model';
import { anIssue } from '../../testing/issue.builder';
import { AppDataRepository } from './app-data.repository';
import { APP_DB, openAppDb } from './db';
import { HealthConfigRepository } from './health-config.repository';
import { SnapshotRepository } from './snapshot.repository';

const SNAPSHOT: ImportSnapshot = {
  id: 'snap-1',
  importedAt: '2026-12-17T10:00:00.000Z',
  fileName: 'e.json',
  format: 'jira-json',
  sprintName: 'Sprint 42',
  issues: [anIssue()],
  warnings: [],
};

describe('AppDataRepository', () => {
  let dbName: string;

  beforeEach(() => {
    dbName = `app-data-test-${crypto.randomUUID()}`;
    TestBed.configureTestingModule({
      providers: [{ provide: APP_DB, useFactory: () => openAppDb(dbName) }],
    });
  });

  afterEach(async () => {
    (await TestBed.inject(APP_DB)).close();
    await deleteDB(dbName);
  });

  it('removes all imports and the saved rule settings', async () => {
    const snapshots = TestBed.inject(SnapshotRepository);
    const config = TestBed.inject(HealthConfigRepository);
    await snapshots.save(SNAPSHOT);
    await config.save({
      ...DEFAULT_HEALTH_CONFIG,
      approval: { ...DEFAULT_HEALTH_CONFIG.approval, mode: 'label' },
    });

    await TestBed.inject(AppDataRepository).clearAll();

    expect(await snapshots.list()).toEqual([]);
    expect(await snapshots.get('snap-1')).toBeUndefined();
    expect(await config.get()).toEqual(DEFAULT_HEALTH_CONFIG);
  });

  it('succeeds on an empty database', async () => {
    await TestBed.inject(AppDataRepository).clearAll();

    expect(await TestBed.inject(SnapshotRepository).list()).toEqual([]);
  });
});
