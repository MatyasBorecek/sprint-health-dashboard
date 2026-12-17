import { Location, ViewportScroller } from '@angular/common';
import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ErrorHandler,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anIssue } from '../testing/issue.builder';
import { App } from './app';
import { appConfig } from './app.config';
import { SnapshotStore } from './data-access';
import { buildHealthReport, DEFAULT_HEALTH_CONFIG, ImportSnapshot } from './domain';
import { SprintPage } from './features/sprint/sprint-page';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 tabindex="-1">Page A</h1>',
})
class PageA {}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 tabindex="-1">Page B</h1><h2 id="notes">Notes</h2>',
})
class PageB {}

/** A page whose heading (and content) renders only after its data has loaded. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (loaded()) {
    <h1 tabindex="-1">Late page</h1>
  }`,
})
class LatePage {
  static readonly loaded = signal(true);
  protected readonly loaded = LatePage.loaded;
}

/** A page whose template throws while it renders. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 tabindex="-1">Broken</h1><p>{{ explode() }}</p>',
})
class BrokenPage {
  protected explode(): string {
    throw new Error('render failed');
  }
}

/** A page whose button handler throws. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 tabindex="-1">Clicky</h1><button type="button" (click)="fail()">Go</button>',
})
class ClickyPage {
  protected fail(): void {
    throw new Error('click failed');
  }
}

/** Records what the router asks the viewport to do (jsdom cannot scroll). */
class FakeScroller {
  readonly calls: string[] = [];
  /** Where the user has scrolled to; the router saves it when leaving a page. */
  position: [number, number] = [0, 0];
  setOffset(): void {
    /* not needed */
  }
  getScrollPosition(): [number, number] {
    return this.position;
  }
  scrollToPosition(position: [number, number]): void {
    this.calls.push(`position ${position.join(',')}`);
  }
  scrollToAnchor(anchor: string): void {
    this.calls.push(`anchor ${anchor}`);
  }
  setHistoryScrollRestoration(): void {
    /* not needed */
  }
}

const PAGES: Routes = [
  { path: 'a', component: PageA },
  { path: 'b', component: PageB },
  { path: 'late', component: LatePage },
  { path: 'broken', component: BrokenPage },
  { path: 'clicky', component: ClickyPage },
];

const snapshot: ImportSnapshot = {
  id: 'snap-1',
  importedAt: '2026-12-02T10:00:00.000Z',
  fileName: 'export.json',
  format: 'jira-json',
  sprintName: 'Sprint 42',
  issues: [anIssue({ key: 'SHD-1' }), anIssue({ key: 'SHD-2', type: 'bug', rawType: 'Bug' })],
  warnings: [],
};

/** Enough of SnapshotStore for the shell and the sprint page. */
const storeStub = () => ({
  latest: signal(null),
  version: signal(0),
  loadReport: async () => ({
    snapshot,
    report: buildHealthReport(snapshot, DEFAULT_HEALTH_CONFIG),
  }),
});

/** Boots the real App with the real app config, so router features run as in the browser. */
async function bootApp(pages: Routes = PAGES, start = 'a', rethrowApplicationErrors = true) {
  const scroller = new FakeScroller();
  TestBed.configureTestingModule({
    // Off for the error specs: the app's own ErrorHandler must see the error, not the test runner.
    rethrowApplicationErrors,
    providers: [
      ...appConfig.providers,
      { provide: ViewportScroller, useValue: scroller },
      { provide: SnapshotStore, useValue: storeStub() },
    ],
  });
  const router = TestBed.inject(Router);
  router.resetConfig([{ path: '', pathMatch: 'full', redirectTo: start }, ...pages]);
  document.body.appendChild(document.createElement('app-root'));
  const appRef = TestBed.inject(ApplicationRef);
  appRef.bootstrap(App);
  await vi.waitFor(() => expect(router.url).toBe(`/${start}`));
  await appRef.whenStable();
  scroller.calls.length = 0;
  const go = async (url: string) => {
    await router.navigateByUrl(url);
    await appRef.whenStable();
  };
  return { scroller, go, appRef, router };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('appConfig', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    document.body.querySelector('app-root')?.remove();
  });

  it('scrolls a newly opened page to the top and still focuses its heading', async () => {
    const { scroller, go } = await bootApp();
    await go('/b');

    await vi.waitFor(() => expect(scroller.calls).toEqual(['position 0,0']));
    expect(document.activeElement?.textContent).toBe('Page B');
  });

  it('restores the back position again once a slow page has rendered its content', async () => {
    const { scroller, go, appRef } = await bootApp();
    const visit = async (url: string) => {
      await go(url);
      await vi.waitFor(() => expect(scroller.calls).toEqual(['position 0,0']));
      scroller.calls.length = 0;
    };
    LatePage.loaded.set(true);
    await visit('/late');
    scroller.position = [0, 640];
    await visit('/b');

    LatePage.loaded.set(false);
    TestBed.inject(Location).back();
    // The router restores at once, while the page is still short (a real browser clamps it).
    await vi.waitFor(() => expect(scroller.calls).toEqual(['position 0,640']));

    LatePage.loaded.set(true);
    await appRef.whenStable();
    await vi.waitFor(() => expect(scroller.calls).toEqual(['position 0,640', 'position 0,640']));
    expect(document.activeElement?.textContent).toBe('Late page');
  });

  it('keeps the scroll position when a filter only changes the query params', async () => {
    const { scroller, appRef, router } = await bootApp(
      [{ path: 'sprints/:snapshotId', component: SprintPage }],
      'sprints/snap-1',
    );
    const search = await vi.waitFor(() => {
      const field = document.querySelector<HTMLInputElement>('app-root input[type=search]');
      expect(field).not.toBeNull();
      return field!;
    });

    search.value = 'SHD-2';
    search.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(router.url).toBe('/sprints/snap-1?q=SHD-2'));
    await appRef.whenStable();
    await sleep(50); // the router scrolls one timer/frame after NavigationEnd

    expect(scroller.calls).toEqual([]);
  });

  it('scrolls to the anchor named by the URL fragment', async () => {
    const { scroller, go } = await bootApp();
    await go('/b#notes');

    await vi.waitFor(() => expect(scroller.calls).toEqual(['anchor notes']));
  });

  describe('uncaught errors', () => {
    const alertText = () => document.querySelector('app-root [role="alert"]')?.textContent;

    async function bootAndCatch() {
      const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      return { ...(await bootApp(PAGES, 'a', false)), logged };
    }

    it('shows an error passed to the ErrorHandler in the shell alert', async () => {
      const { appRef } = await bootAndCatch();

      TestBed.inject(ErrorHandler).handleError(new Error('boom'));
      await appRef.whenStable();

      expect(alertText()).toContain('Something went wrong');
    });

    it('shows an error thrown while a routed page renders', async () => {
      const { router, appRef, logged } = await bootAndCatch();

      await router.navigateByUrl('/broken');
      await appRef.whenStable();

      expect(alertText()).toContain('Something went wrong');
      expect(logged).toHaveBeenCalledWith(expect.objectContaining({ message: 'render failed' }));
    });

    it('shows an error thrown by a click handler', async () => {
      const { go, appRef, logged } = await bootAndCatch();
      await go('/clicky');

      document.querySelector<HTMLButtonElement>('app-root main button')!.click();
      await appRef.whenStable();

      expect(alertText()).toContain('Something went wrong');
      expect(logged).toHaveBeenCalledWith(expect.objectContaining({ message: 'click failed' }));
    });

    it('shows an error that reaches the window outside Angular', async () => {
      const { appRef, logged } = await bootAndCatch();
      const error = new Error('stray failure');

      window.dispatchEvent(new ErrorEvent('error', { error, message: error.message }));
      await appRef.whenStable();

      expect(alertText()).toContain('Something went wrong');
      expect(logged).toHaveBeenCalledWith(error);
    });
  });
});
