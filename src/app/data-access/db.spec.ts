import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { deleteDB } from 'idb';
import { APP_DB, AppDb, DB_NAME, DB_VERSION, openAppDb } from './db';

describe('openAppDb', () => {
  let dbName: string;
  let db: AppDb | undefined;

  beforeEach(() => {
    dbName = `db-test-${crypto.randomUUID()}`;
    db = undefined;
  });

  afterEach(async () => {
    db?.close();
    await deleteDB(dbName);
  });

  it('creates every store and the importedAt index in a new database', async () => {
    db = await openAppDb(dbName);

    expect(db.version).toBe(DB_VERSION);
    expect([...db.objectStoreNames].sort()).toEqual([
      'settings',
      'snapshot-issues',
      'snapshot-meta',
    ]);
    const meta = db.transaction('snapshot-meta').objectStore('snapshot-meta');
    expect(meta.keyPath).toBe('id');
    expect([...meta.indexNames]).toEqual(['importedAt']);
  });

  it('keeps stored data when an existing database is opened again', async () => {
    const first = await openAppDb(dbName);
    await first.put('snapshot-issues', { id: 'snap-1', issues: [] });
    first.close();

    db = await openAppDb(dbName);

    expect(await db.get('snapshot-issues', 'snap-1')).toEqual({ id: 'snap-1', issues: [] });
  });
});

describe('APP_DB', () => {
  afterEach(async () => {
    (await TestBed.inject(APP_DB)).close();
    await deleteDB(DB_NAME);
  });

  it('opens the app database by its real name when nothing overrides it', async () => {
    const db = await TestBed.inject(APP_DB);

    expect(db.name).toBe(DB_NAME);
    expect(db.version).toBe(DB_VERSION);
  });

  it('opens the database once and shares it between injections', async () => {
    expect(TestBed.inject(APP_DB)).toBe(TestBed.inject(APP_DB));
  });
});
