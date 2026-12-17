import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  appProviders,
  clearAll,
  importFixture,
  startApp as start,
  stopAppAndDeleteDb,
} from '../testing/app-driver';
import { expectNoAxeViolations } from '../testing/axe';
import { DEFAULT_HEALTH_CONFIG } from './domain';

/**
 * The real app end to end: real routes, real store and repositories over fake-indexeddb, a real
 * Jira export (synthetic fixture). Each screen is also checked with axe at page level, shell included.
 * What jsdom cannot check (contrast, the real worker, a reload) is in the *.browser.spec.ts files.
 */
describe('App (integrated)', () => {
  let dbName: string;

  beforeEach(() => {
    dbName = `app-test-${crypto.randomUUID()}`;
    TestBed.configureTestingModule({ providers: appProviders(dbName) });
  });

  afterEach(() => stopAppAndDeleteDb(dbName));

  it('opens the import screen when nothing is stored', async () => {
    const app = await start();
    await app.go('/', 'Import');

    expect(app.router.url).toBe('/import');
    expect(app.el.textContent).toContain('No imports yet.');
    await expectNoAxeViolations(app.el, { page: true });
  });

  it('imports an export and shows its sprint report', async () => {
    const app = await start();
    await importFixture(app);

    expect(app.el.querySelector('nav a[href="/sprints/snap-1"]')?.textContent).toContain(
      'Sprint 42',
    );
    expect(app.el.querySelectorAll('app-severity-badge').length).toBeGreaterThan(0);
    await expectNoAxeViolations(app.el, { page: true });
  });

  it('opens a ticket from a finding and returns to the newest import from /', async () => {
    const app = await start();
    await importFixture(app);
    const finding = app.el.querySelector<HTMLAnchorElement>('a[href^="/sprints/snap-1/SHD-"]')!;
    const key = finding.textContent!.trim();

    await app.go(finding.getAttribute('href')!, key);
    await expectNoAxeViolations(app.el, { page: true });

    await app.go('/', 'Sprint 42');
    expect(app.router.url).toBe('/sprints/snap-1');
  });

  it('sends an unknown URL to the newest import', async () => {
    const app = await start();
    await importFixture(app);
    await app.go('/trends', 'Trends');

    await app.go('/no/such/page', 'Sprint 42');
    expect(app.router.url).toBe('/sprints/snap-1');
  });

  it('shows trends across two imports', async () => {
    const app = await start();
    await importFixture(app);
    await importFixture(app, 'snap-2');

    await app.go('/trends', 'Trends');
    await app.until(
      () => app.el.querySelector('#range-from, app-line-chart') !== null,
      'the range picker or a chart',
    );

    expect(app.el.querySelector('#range-from')).not.toBeNull();
    expect(app.el.querySelectorAll('app-line-chart').length).toBeGreaterThan(0);
    await expectNoAxeViolations(app.el, { page: true });
  });

  it('forgets every import after clearing all data', async () => {
    const app = await start();
    await importFixture(app);
    await app.go('/import', 'Import');
    await app.until(() => app.el.textContent!.includes('Sprint 42'), 'the stored import');

    await app.click('Clear all data…');
    await app.click('Yes, delete everything');
    await app.until(() => app.el.textContent!.includes('No imports yet.'), 'the empty list');

    expect(app.el.querySelector('nav a[href="/sprints/snap-1"]')).toBeNull();
    await app.go('/sprints/snap-1', 'Import not found');
    await expectNoAxeViolations(app.el, { page: true });
  });

  it('shows the default rules after clearing all data when other rules were saved', async () => {
    const app = await start();
    await app.go('/import', 'Import');
    app.type('#rule-prefix', 'cause:');
    await app.click('Save rules');
    await app.until(
      () => app.el.querySelector('app-rule-settings .status')!.textContent!.includes('saved'),
      'the saved rules',
    );

    await clearAll(app);

    expect(app.field('#rule-prefix').value).toBe(DEFAULT_HEALTH_CONFIG.rootCause.labelPrefix);
  });

  it('drops unsaved rule edits after clearing all data when the stored rules are the defaults', async () => {
    const app = await start();
    await app.go('/import', 'Import');
    await app.until(
      () => app.field('#rule-prefix').value === DEFAULT_HEALTH_CONFIG.rootCause.labelPrefix,
      'the stored rules in the form',
    );
    app.type('#rule-prefix', 'cause:');
    await app.fixture.whenStable();

    await clearAll(app);

    expect(app.field('#rule-prefix').value).toBe(DEFAULT_HEALTH_CONFIG.rootCause.labelPrefix);
  });
});
