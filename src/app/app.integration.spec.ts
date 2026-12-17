import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { deleteDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '../testing/axe';
import { SPRINT_EXPORT_JSON } from '../testing/fixtures/sprint-export.fixture';
import { App } from './app';
import { routes } from './app.routes';
import { APP_DB, CLOCK, ID_GENERATOR, openAppDb } from './data-access';

/**
 * The real app end to end: real routes, real store and repositories over fake-indexeddb, a real
 * Jira export (synthetic fixture). Each screen is also checked with axe at page level, shell included.
 */
describe('App (integrated)', () => {
  let dbName: string;
  let ids: number;

  beforeEach(() => {
    ids = 0;
    dbName = `app-test-${crypto.randomUUID()}`;
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: APP_DB, useFactory: () => openAppDb(dbName) },
        { provide: CLOCK, useValue: () => new Date('2026-12-17T10:00:00.000Z') },
        { provide: ID_GENERATOR, useValue: () => `snap-${++ids}` },
      ],
    });
  });

  afterEach(async () => {
    (await TestBed.inject(APP_DB)).close();
    await deleteDB(dbName);
  });

  async function start() {
    const fixture = TestBed.createComponent(App);
    const el = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    /** IndexedDB callbacks are macrotasks Angular does not track; poll until the screen shows it. */
    const until = async (done: () => boolean, what: string) => {
      for (let i = 0; i < 100; i++) {
        await fixture.whenStable();
        if (done()) return;
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      throw new Error(`Timed out waiting for ${what}; page: ${el.textContent}`);
    };
    const h1 = () => el.querySelector('h1')?.textContent?.trim() ?? '';
    const go = async (url: string, heading: string) => {
      await router.navigateByUrl(url);
      await until(() => h1().includes(heading), `"${heading}" at ${url}`);
    };
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
    const click = async (text: string) => {
      const target = button(text);
      if (!target) throw new Error(`No button "${text}"`);
      target.click();
      await fixture.whenStable();
    };
    return { fixture, el, router, until, h1, go, button, click };
  }

  async function importFixture(app: Awaited<ReturnType<typeof start>>, id = 'snap-1') {
    await app.go('/import', 'Import');
    const input = app.el.querySelector<HTMLInputElement>('#export-file')!;
    Object.defineProperty(input, 'files', {
      value: [{ name: 'sprint-42.json', text: async () => SPRINT_EXPORT_JSON }],
    });
    input.dispatchEvent(new Event('change'));
    await app.until(() => app.button('Save import') !== undefined, 'the preview');
    await app.click('Save import');
    await app.until(() => app.router.url === `/sprints/${id}`, 'the sprint page');
    await app.until(() => app.h1().includes('Sprint 42'), 'the sprint heading');
  }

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

  it('shows trends across two imports', async () => {
    const app = await start();
    await importFixture(app);
    await importFixture(app, 'snap-2');

    await app.go('/trends', 'Trends');
    await app.until(() => app.el.querySelector('[role="status"]') === null, 'the trends');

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
});
