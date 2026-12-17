// Drives the whole app in a TestBed for integration specs (jsdom and browser). Imported by specs only.
import { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { deleteDB } from 'idb';
import { vi } from 'vitest';
import { App } from '../app/app';
import { routes } from '../app/app.routes';
import { APP_DB, CLOCK, ID_GENERATOR, openAppDb } from '../app/data-access';
import { SPRINT_EXPORT_JSON } from './fixtures/sprint-export.fixture';

/** A fixed "now" for every integration spec, so reports and trends are deterministic. */
export const TEST_NOW = '2026-12-17T10:00:00.000Z';

/**
 * Real routes and a real store over the IndexedDB named `dbName` (fake-indexeddb in jsdom, the
 * browser's own in browser specs). Import ids are `snap-1`, `snap-2`, … in import order.
 */
export function appProviders(dbName: string): (Provider | EnvironmentProviders)[] {
  let ids = 0;
  return [
    provideRouter(routes, withComponentInputBinding()),
    { provide: APP_DB, useFactory: () => openAppDb(dbName) },
    { provide: CLOCK, useValue: () => new Date(TEST_NOW) },
    { provide: ID_GENERATOR, useValue: () => `snap-${++ids}` },
  ];
}

/** Destroys the app (so nothing touches the database while it closes), then closes the database. */
export async function stopApp(): Promise<void> {
  const db = await TestBed.inject(APP_DB);
  TestBed.resetTestingModule();
  db.close();
}

/** {@link stopApp}, then deletes the database. */
export async function stopAppAndDeleteDb(dbName: string): Promise<void> {
  await stopApp();
  await deleteDB(dbName);
}

export type AppDriver = Awaited<ReturnType<typeof startApp>>;

/** Renders the app shell; the TestBed must already be configured with {@link appProviders}. */
export async function startApp() {
  const fixture = TestBed.createComponent(App);
  const el = fixture.nativeElement as HTMLElement;
  const router = TestBed.inject(Router);
  /** IndexedDB callbacks are macrotasks Angular does not track; wait until the screen shows it. */
  const until = (done: () => boolean, what: string) =>
    vi.waitFor(
      async () => {
        await fixture.whenStable();
        if (!done()) {
          throw new Error(`Timed out waiting for ${what}; page: ${el.textContent}`);
        }
      },
      { timeout: 3000, interval: 10 },
    );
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
  const field = (selector: string) => el.querySelector<HTMLInputElement>(selector)!;
  const type = (selector: string, value: string) => {
    field(selector).value = value;
    field(selector).dispatchEvent(new Event('input'));
  };
  return { fixture, el, router, until, h1, go, button, click, field, type };
}

/** Chooses the synthetic Sprint 42 export on the import screen and waits for its preview. */
export async function previewFixture(app: AppDriver): Promise<void> {
  await app.go('/import', 'Import');
  const input = app.el.querySelector<HTMLInputElement>('#export-file')!;
  Object.defineProperty(input, 'files', {
    value: [{ name: 'sprint-42.json', text: async () => SPRINT_EXPORT_JSON }],
  });
  input.dispatchEvent(new Event('change'));
  await app.until(() => app.button('Save import') !== undefined, 'the preview');
}

/** Imports the synthetic Sprint 42 export through the import screen and waits for its report. */
export async function importFixture(app: AppDriver, id = 'snap-1'): Promise<void> {
  await previewFixture(app);
  await app.click('Save import');
  await app.until(() => app.router.url === `/sprints/${id}`, 'the sprint page');
  await app.until(() => app.h1().includes('Sprint 42'), 'the sprint heading');
}

/** Clears all stored data through the import screen's confirm dialog. */
export async function clearAll(app: AppDriver): Promise<void> {
  await app.click('Clear all data…');
  await app.click('Yes, delete everything');
  await app.until(
    () => app.el.querySelector('app-stored-imports .status')!.textContent!.includes('deleted'),
    'the clear-all confirmation',
  );
}
