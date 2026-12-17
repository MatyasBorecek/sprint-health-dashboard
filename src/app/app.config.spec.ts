import { ViewportScroller } from '@angular/common';
import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ErrorHandler,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { SnapshotStore } from './data-access';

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

/** Records what the router asks the viewport to do (jsdom cannot scroll). */
class FakeScroller {
  readonly calls: string[] = [];
  setOffset(): void {
    /* not needed */
  }
  getScrollPosition(): [number, number] {
    return [0, 0];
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

/** Boots the real App with the real app config, so router features run as in the browser. */
async function bootApp() {
  const scroller = new FakeScroller();
  TestBed.configureTestingModule({
    providers: [
      ...appConfig.providers,
      { provide: ViewportScroller, useValue: scroller },
      { provide: SnapshotStore, useValue: { latest: signal(null) } },
    ],
  });
  const router = TestBed.inject(Router);
  router.resetConfig([
    { path: '', pathMatch: 'full', redirectTo: 'a' },
    { path: 'a', component: PageA },
    { path: 'b', component: PageB },
  ]);
  document.body.appendChild(document.createElement('app-root'));
  const appRef = TestBed.inject(ApplicationRef);
  appRef.bootstrap(App);
  await vi.waitFor(() => expect(router.url).toBe('/a'));
  await appRef.whenStable();
  scroller.calls.length = 0;
  const go = async (url: string) => {
    await router.navigateByUrl(url);
    await appRef.whenStable();
  };
  return { scroller, go, appRef };
}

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

  it('scrolls to the anchor named by the URL fragment', async () => {
    const { scroller, go } = await bootApp();
    await go('/b#notes');

    await vi.waitFor(() => expect(scroller.calls).toEqual(['anchor notes']));
  });

  it('shows an uncaught error in the shell alert', async () => {
    const { appRef } = await bootApp();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    TestBed.inject(ErrorHandler).handleError(new Error('boom'));
    await appRef.whenStable();

    expect(document.querySelector('app-root [role="alert"]')?.textContent).toContain(
      'Something went wrong',
    );
  });
});
