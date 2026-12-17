import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { deleteDB } from 'idb';
import { anIssue } from '../../testing/issue.builder';
import { ImportSnapshot } from '../domain/model';
import { APP_DB, openAppDb } from './db';
import { SnapshotRepository } from './snapshot.repository';

let n = 0;
function aSnapshot(overrides: Partial<ImportSnapshot> = {}): ImportSnapshot {
  n += 1;
  return {
    id: `snap-${n}`,
    importedAt: '2026-12-01T09:00:00.000Z',
    fileName: 'export.json',
    format: 'jira-json',
    sprintName: 'Sprint 42',
    issues: [anIssue(), anIssue()],
    warnings: ['w1'],
    ...overrides,
  };
}

describe('SnapshotRepository', () => {
  let dbName: string;
  let repo: SnapshotRepository;

  beforeEach(() => {
    n += 1;
    dbName = `test-db-${n}-${Math.random()}`;
    TestBed.configureTestingModule({
      providers: [{ provide: APP_DB, useFactory: () => openAppDb(dbName) }],
    });
    repo = TestBed.inject(SnapshotRepository);
  });

  afterEach(async () => {
    (await TestBed.inject(APP_DB)).close();
    await deleteDB(dbName);
  });

  it('round-trips a snapshot', async () => {
    const snap = aSnapshot();
    await repo.save(snap);
    expect(await repo.get(snap.id)).toEqual(snap);
  });

  it('returns undefined for an unknown id', async () => {
    expect(await repo.get('nope')).toBeUndefined();
  });

  it('lists newest first with issueCount and no issues', async () => {
    const old = aSnapshot({ importedAt: '2026-11-01T09:00:00.000Z' });
    const recent = aSnapshot({ importedAt: '2026-12-10T09:00:00.000Z' });
    await repo.save(old);
    await repo.save(recent);
    const list = await repo.list();
    expect(list.map((m) => m.id)).toEqual([recent.id, old.id]);
    expect(list[0].issueCount).toBe(2);
    expect('issues' in list[0]).toBe(false);
  });

  it('getMany returns oldest first and skips unknown ids', async () => {
    const a = aSnapshot({ importedAt: '2026-11-01T09:00:00.000Z' });
    const b = aSnapshot({ importedAt: '2026-12-10T09:00:00.000Z' });
    await repo.save(a);
    await repo.save(b);
    const result = await repo.getMany([b.id, 'missing', a.id]);
    expect(result.map((s) => s.id)).toEqual([a.id, b.id]);
  });

  it('delete removes both stores', async () => {
    const snap = aSnapshot();
    await repo.save(snap);
    await repo.delete(snap.id);
    const db = await TestBed.inject(APP_DB);
    expect(await db.get('snapshot-meta', snap.id)).toBeUndefined();
    expect(await db.get('snapshot-issues', snap.id)).toBeUndefined();
  });

  it('clear empties everything', async () => {
    await repo.save(aSnapshot());
    await repo.save(aSnapshot());
    await repo.clear();
    const db = await TestBed.inject(APP_DB);
    expect(await repo.list()).toEqual([]);
    expect(await db.count('snapshot-issues')).toBe(0);
  });
});
