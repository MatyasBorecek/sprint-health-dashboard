import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { deleteDB } from 'idb';
import {
  SPRINT_EXPORT_CSV,
  SPRINT_EXPORT_JSON,
} from '../../testing/fixtures/sprint-export.fixture';
import { CLOCK, ID_GENERATOR } from './clock';
import { APP_DB, openAppDb } from './db';
import { SnapshotStore } from './snapshot.store';

describe('SnapshotStore', () => {
  let dbName: string;
  let store: SnapshotStore;
  let ids: number;

  beforeEach(() => {
    ids = 0;
    dbName = `store-test-${crypto.randomUUID()}`;
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_DB, useFactory: () => openAppDb(dbName) },
        { provide: CLOCK, useValue: () => new Date('2026-12-17T10:00:00.000Z') },
        { provide: ID_GENERATOR, useValue: () => `snap-${++ids}` },
      ],
    });
    store = TestBed.inject(SnapshotStore);
  });

  afterEach(async () => {
    (await TestBed.inject(APP_DB)).close();
    await deleteDB(dbName);
  });

  it('stores an import under the sprint most issues belong to', async () => {
    const snapshot = await store.importFile({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });

    expect(snapshot).toMatchObject({
      id: 'snap-1',
      importedAt: '2026-12-17T10:00:00.000Z',
      format: 'jira-json',
      sprintName: 'Sprint 42',
    });
  });

  it('keeps an explicitly chosen sprint', async () => {
    const snapshot = await store.importFile(
      { fileName: 'e.csv', content: SPRINT_EXPORT_CSV },
      'Sprint 43',
    );
    expect(snapshot.sprintName).toBe('Sprint 43');
  });

  it('builds a health report for a stored snapshot', async () => {
    await store.importFile({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });

    const loaded = await store.loadReport('snap-1');

    expect(loaded?.report.results.map((r) => r.checkId)).toContain('unapproved-stories');
    expect(loaded?.report.overall).not.toBe('ok');
  });

  it('returns undefined for an unknown snapshot', async () => {
    expect(await store.loadReport('nope')).toBeUndefined();
  });

  it('refreshes the snapshot list after an import', async () => {
    await store.importFile({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });
    TestBed.tick();
    await vi.waitFor(() => expect(store.latest()?.id).toBe('snap-1'));
  });

  it('builds one trend point per import', async () => {
    await store.importFile({ fileName: 'a.json', content: SPRINT_EXPORT_JSON });
    await store.importFile({ fileName: 'b.csv', content: SPRINT_EXPORT_CSV });

    const trends = await store.loadTrends();

    expect(trends.length).toBeGreaterThan(0);
    expect(trends.every((series) => series.points.length === 2)).toBe(true);
  });
});
