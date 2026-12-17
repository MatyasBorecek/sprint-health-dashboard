import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { deleteDB } from 'idb';
import { DEFAULT_HEALTH_CONFIG, HealthConfig } from '../domain/model';
import { APP_DB, HEALTH_CONFIG_KEY, openAppDb } from './db';
import { HealthConfigRepository } from './health-config.repository';

let n = 0;

describe('HealthConfigRepository', () => {
  let dbName: string;
  let repo: HealthConfigRepository;

  beforeEach(() => {
    n += 1;
    dbName = `test-config-db-${n}-${Math.random()}`;
    TestBed.configureTestingModule({
      providers: [{ provide: APP_DB, useFactory: () => openAppDb(dbName) }],
    });
    repo = TestBed.inject(HealthConfigRepository);
  });

  afterEach(async () => {
    (await TestBed.inject(APP_DB)).close();
    await deleteDB(dbName);
  });

  it('returns defaults when nothing is stored', async () => {
    expect(await repo.get()).toEqual(DEFAULT_HEALTH_CONFIG);
  });

  it('deep-merges a stored partial over defaults', async () => {
    const db = await TestBed.inject(APP_DB);
    const partial = { approval: { mode: 'label' } } as unknown as HealthConfig;
    await db.put('settings', partial, HEALTH_CONFIG_KEY);
    const config = await repo.get();
    expect(config.approval.mode).toBe('label');
    expect(config.approval.unapprovedStatuses).toEqual(
      DEFAULT_HEALTH_CONFIG.approval.unapprovedStatuses,
    );
    expect(config.rootCause).toEqual(DEFAULT_HEALTH_CONFIG.rootCause);
  });

  it('keeps the default for a field stored as undefined', async () => {
    const db = await TestBed.inject(APP_DB);
    const partial = {
      approval: { mode: 'label', approvedLabels: undefined },
      rootCause: undefined,
    } as unknown as HealthConfig;
    await db.put('settings', partial, HEALTH_CONFIG_KEY);

    const config = await repo.get();

    expect(config.approval.mode).toBe('label');
    expect(config.approval.approvedLabels).toEqual(DEFAULT_HEALTH_CONFIG.approval.approvedLabels);
    expect(config.rootCause).toEqual(DEFAULT_HEALTH_CONFIG.rootCause);
  });

  it('replaces a default list with the stored one instead of merging the arrays', async () => {
    const db = await TestBed.inject(APP_DB);
    const partial = { testDebt: { debtLabels: ['only-this'] } } as unknown as HealthConfig;
    await db.put('settings', partial, HEALTH_CONFIG_KEY);

    expect((await repo.get()).testDebt.debtLabels).toEqual(['only-this']);
  });

  it('falls back to the defaults when the stored value is not an object', async () => {
    const db = await TestBed.inject(APP_DB);
    await db.put('settings', ['garbage'] as unknown as HealthConfig, HEALTH_CONFIG_KEY);

    expect(await repo.get()).toEqual(DEFAULT_HEALTH_CONFIG);
  });

  it('saves and reads back, then resets to defaults', async () => {
    const custom: HealthConfig = {
      ...DEFAULT_HEALTH_CONFIG,
      testDebt: { ...DEFAULT_HEALTH_CONFIG.testDebt, debtLabels: ['x'] },
    };
    await repo.save(custom);
    expect(await repo.get()).toEqual(custom);
    await repo.reset();
    expect(await repo.get()).toEqual(DEFAULT_HEALTH_CONFIG);
  });
});
