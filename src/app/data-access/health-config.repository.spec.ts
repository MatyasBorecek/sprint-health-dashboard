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
