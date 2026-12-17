import { TestBed } from '@angular/core/testing';
import { deleteDB } from 'idb';
import { afterEach, describe, expect, it } from 'vitest';
import { AppDriver, appProviders, importFixture, startApp, stopApp } from '../testing/app-driver';

/**
 * An import survives a reload: stored in the browser's real IndexedDB (not fake-indexeddb), read
 * back by a freshly started app with nothing in memory, and rendered as the same sprint report.
 */
describe('App persistence (browser)', () => {
  const dbName = `persistence-test-${crypto.randomUUID()}`;

  const boot = (): Promise<AppDriver> => {
    TestBed.configureTestingModule({ providers: appProviders(dbName) });
    return startApp();
  };

  /** What the sprint report shows: headings, severity badges and links to the flagged tickets. */
  const reportOf = (app: AppDriver) => ({
    headings: [...app.el.querySelectorAll('main h1, main h2')].map((h) => h.textContent!.trim()),
    badges: [...app.el.querySelectorAll('app-severity-badge')].map((b) => b.textContent!.trim()),
    findings: [...app.el.querySelectorAll('a[href^="/sprints/snap-1/SHD-"]')].map((a) =>
      a.getAttribute('href'),
    ),
  });

  afterEach(async () => {
    try {
      await stopApp();
    } finally {
      await deleteDB(dbName);
    }
  });

  it('shows the same sprint report after a reload', async () => {
    const first = await boot();
    await importFixture(first);
    const before = reportOf(first);
    expect(before.badges.length).toBeGreaterThan(0);
    expect(before.findings.length).toBeGreaterThan(0);

    await stopApp();
    const second = await boot();
    await second.go('/', 'Sprint 42');

    expect(second.router.url).toBe('/sprints/snap-1');
    expect(reportOf(second)).toEqual(before);
  });
});
