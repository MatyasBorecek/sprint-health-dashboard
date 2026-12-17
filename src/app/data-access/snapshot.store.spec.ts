import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { deleteDB } from 'idb';
import { DEFAULT_HEALTH_CONFIG } from '../domain/model';
import {
  SPRINT_EXPORT_CSV,
  SPRINT_EXPORT_JSON,
} from '../../testing/fixtures/sprint-export.fixture';
import { fakeWorkerFactory } from '../../testing/parser-worker.fake';
import { CLOCK, ID_GENERATOR } from './clock';
import { APP_DB, openAppDb } from './db';
import { ImportError } from '../import';
import { PARSER_WORKER, WORKER_CRASHED_MESSAGE, WORKER_THRESHOLD_CHARS } from './jira-parser';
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

  it('previews a file with its suggested sprint', () => {
    const preview = store.preview({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });

    expect(preview.suggestedSprint).toBe('Sprint 42');
    expect(preview.issues.length).toBeGreaterThan(0);
  });

  it('lists the field candidates of a file', () => {
    const candidates = store.fieldCandidates({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });

    expect(candidates.storyPoints.map((o) => o.id)).toEqual(['customfield_10016']);
    expect(candidates.sprint.map((o) => o.id)).toEqual(['customfield_10020']);
  });

  it('applies a field mapping to the preview and the stored import', async () => {
    const file = { fileName: 'e.json', content: SPRINT_EXPORT_JSON };
    const unmapped = { storyPoints: ['customfield_99999'], sprint: ['customfield_99999'] };

    const preview = store.preview(file, unmapped);
    const snapshot = await store.importFile(file, undefined, unmapped);

    expect(preview.issues.every((i) => i.storyPoints === null)).toBe(true);
    expect(preview.suggestedSprint).toBeNull();
    expect(snapshot.sprintName).toBeNull();
    expect(snapshot.issues.every((i) => i.sprints.length === 0)).toBe(true);
  });

  it('throws on preview of an unusable file', () => {
    expect(() => store.preview({ fileName: 'e.txt', content: 'hello' })).toThrow();
  });

  it('recomputes a report with the saved config, and with defaults after a reset', async () => {
    await store.importFile({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });
    const unapproved = async () =>
      (await store.loadReport('snap-1'))?.report.results.find(
        (r) => r.checkId === 'unapproved-stories',
      )?.findings.length;
    const before = await unapproved();

    await store.saveConfig({
      ...DEFAULT_HEALTH_CONFIG,
      approval: { ...DEFAULT_HEALTH_CONFIG.approval, unapprovedStatuses: [] },
    });
    const afterSave = await unapproved();
    await store.resetConfig();

    expect(before).toBeGreaterThan(0);
    expect(afterSave).toBe(0);
    expect(await unapproved()).toBe(before);
  });

  it('bumps the version after a write so screens can reload', async () => {
    const start = store.version();

    await store.resetConfig();

    expect(store.version()).toBeGreaterThan(start);
  });

  it('empties the snapshot list when the last import is deleted', async () => {
    await store.importFile({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });
    await store.delete('snap-1');
    TestBed.tick();

    await vi.waitFor(() => expect(store.snapshots.value()).toEqual([]));
    expect(store.latest()).toBeNull();
  });

  it('clears all imports and resets the config', async () => {
    await store.importFile({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });
    await store.saveConfig({
      ...DEFAULT_HEALTH_CONFIG,
      approval: { ...DEFAULT_HEALTH_CONFIG.approval, mode: 'label' },
    });

    await store.clearAll();
    TestBed.tick();

    await vi.waitFor(() => expect(store.snapshots.value()).toEqual([]));
    await vi.waitFor(() => expect(store.config.value()).toEqual(DEFAULT_HEALTH_CONFIG));
    expect(await store.loadReport('snap-1')).toBeUndefined();
  });
});

describe('SnapshotStore with a parser worker', () => {
  const big = {
    fileName: 'big.json',
    content: SPRINT_EXPORT_JSON.padEnd(WORKER_THRESHOLD_CHARS + 1, ' '),
  };
  let dbName: string;

  function storeWith(factory: () => Worker): SnapshotStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_DB, useFactory: () => openAppDb(dbName) },
        { provide: CLOCK, useValue: () => new Date('2026-12-17T10:00:00.000Z') },
        { provide: ID_GENERATOR, useValue: () => 'snap-1' },
        { provide: PARSER_WORKER, useValue: factory },
      ],
    });
    return TestBed.inject(SnapshotStore);
  }

  beforeEach(() => {
    dbName = `store-worker-test-${crypto.randomUUID()}`;
  });

  afterEach(async () => {
    (await TestBed.inject(APP_DB)).close();
    await deleteDB(dbName);
  });

  it('parses a big import in the worker and stores it', async () => {
    const workers = fakeWorkerFactory();
    const store = storeWith(workers.factory);

    const snapshot = await store.importFile(big);

    expect(workers.started).toHaveLength(1);
    expect(snapshot).toMatchObject({ id: 'snap-1', sprintName: 'Sprint 42' });
    expect((await store.loadReport('snap-1'))?.snapshot.issues).toHaveLength(31);
  });

  it('rejects a big unusable import with the main-thread message and stores nothing', async () => {
    const store = storeWith(fakeWorkerFactory().factory);
    const broken = { fileName: 'big.json', content: '{ not json'.padEnd(big.content.length, ' ') };

    const failure = store.importFile(broken);

    await expect(failure).rejects.toBeInstanceOf(ImportError);
    await expect(failure).rejects.toThrow('The file is not valid JSON.');
    expect(await store.loadReport('snap-1')).toBeUndefined();
  });

  it('rejects a big import whose worker crashes and stores nothing', async () => {
    const crashing = fakeWorkerFactory('crash');
    const store = storeWith(crashing.factory);

    await expect(store.importFile(big)).rejects.toThrow(WORKER_CRASHED_MESSAGE);
    expect(crashing.started).toHaveLength(1);
    expect(await store.loadReport('snap-1')).toBeUndefined();
  });

  it('does not store an import that was still parsing when all data was cleared', async () => {
    const store = storeWith(fakeWorkerFactory().factory);

    const importing = store.importFile(big);
    await store.clearAll();

    await expect(importing).rejects.toThrow(
      'The import was cancelled because all data was cleared.',
    );
    expect(await store.loadReport('snap-1')).toBeUndefined();
  });

  it('stores an import started after a clear', async () => {
    const store = storeWith(fakeWorkerFactory().factory);
    await store.clearAll();

    expect((await store.importFile(big)).id).toBe('snap-1');
  });

  it('stops the worker when the preview is aborted', async () => {
    const workers = fakeWorkerFactory('silent');
    const store = storeWith(workers.factory);
    const controller = new AbortController();

    const preview = store.loadPreview(big, undefined, { signal: controller.signal });
    controller.abort();

    await expect(preview).rejects.toMatchObject({ name: 'AbortError' });
    expect(workers.started[0].terminated).toBe(true);
  });

  it('rejects the field candidates when aborted', async () => {
    const store = storeWith(fakeWorkerFactory('silent').factory);

    await expect(
      store.loadFieldCandidates(big, { signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('previews a big file in the worker with its suggested sprint', async () => {
    const workers = fakeWorkerFactory();
    const store = storeWith(workers.factory);

    const preview = await store.loadPreview(big);

    expect(workers.started).toHaveLength(1);
    expect(preview.suggestedSprint).toBe('Sprint 42');
    expect(preview.issues).toHaveLength(31);
  });

  it('previews a small file on the main thread with the mapping applied', async () => {
    const workers = fakeWorkerFactory();
    const store = storeWith(workers.factory);

    const preview = await store.loadPreview(
      { fileName: 'e.json', content: SPRINT_EXPORT_JSON },
      { sprint: ['customfield_99999'] },
    );

    expect(workers.started).toHaveLength(0);
    expect(preview.suggestedSprint).toBeNull();
  });

  it('rejects the preview of an unusable file', async () => {
    const store = storeWith(fakeWorkerFactory().factory);

    await expect(store.loadPreview({ fileName: 'e.txt', content: 'hello' })).rejects.toThrow(
      ImportError,
    );
  });

  it('lists the field candidates of a big file from the worker', async () => {
    const workers = fakeWorkerFactory();
    const store = storeWith(workers.factory);

    const candidates = await store.loadFieldCandidates(big);

    expect(workers.started).toHaveLength(1);
    expect(candidates.storyPoints.map((o) => o.id)).toEqual(['customfield_10016']);
    expect(candidates.sprint.map((o) => o.id)).toEqual(['customfield_10020']);
  });
});
