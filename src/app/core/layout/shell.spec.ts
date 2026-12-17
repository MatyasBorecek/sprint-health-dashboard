import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SnapshotStore } from '../../data-access';
import { expectNoAxeViolations } from '../../../testing/axe';
import { AppErrorHandler } from '../error/app-error-handler';
import { Shell } from './shell';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 tabindex="-1">Page A</h1>',
})
class PageA {}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1 tabindex="-1">Page B</h1><input aria-label="Filter" />',
})
class PageB {}

/** A page that renders its heading only once its data has loaded, like the sprint page. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (loaded()) {
    <h1 tabindex="-1">Late page</h1>
  }`,
})
class LatePage {
  static readonly loaded = signal(false);
  protected readonly loaded = LatePage.loaded;
}

/** A page that shows a loading note first and its heading only after that. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@switch (step()) {
    @case ('loading') {
      <p>Loading…</p>
    }
    @case ('ready') {
      <h1 tabindex="-1">Stepped page</h1>
    }
  }`,
})
class SteppedPage {
  static readonly step = signal<'blank' | 'loading' | 'ready'>('blank');
  protected readonly step = SteppedPage.step;
}

async function renderShell(
  latest: { id: string; sprintName?: string; fileName: string } | null = null,
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'a', component: PageA },
        { path: 'b', component: PageB },
        { path: 'import', component: PageA },
        { path: 'late', component: LatePage },
        { path: 'stepped', component: SteppedPage },
      ]),
      { provide: SnapshotStore, useValue: { latest: signal(latest) } },
    ],
  });
  const fixture = TestBed.createComponent(Shell);
  const router = TestBed.inject(Router);
  const go = async (url: string) => {
    await router.navigateByUrl(url);
    await fixture.whenStable();
  };
  await go('/a');
  return { el: fixture.nativeElement as HTMLElement, go, fixture };
}

describe('Shell', () => {
  it('keeps the browser focus on the first navigation', async () => {
    const { el } = await renderShell();
    expect(document.activeElement).not.toBe(el.querySelector('h1'));
  });

  it('moves focus to the new page heading after an in-app navigation', async () => {
    const { el, go } = await renderShell();
    await go('/b');
    expect(document.activeElement).toBe(el.querySelector('h1'));
    expect(document.activeElement?.textContent).toBe('Page B');
  });

  it('moves focus to a heading that renders after the page data loads', async () => {
    LatePage.loaded.set(false);
    const { el, go, fixture } = await renderShell();
    await go('/late');
    expect(document.activeElement).toBe(el.querySelector('main'));

    LatePage.loaded.set(true);
    await fixture.whenStable();

    expect(document.activeElement).toBe(el.querySelector('main h1'));
  });

  it('keeps waiting for the heading while the page renders other content first', async () => {
    SteppedPage.step.set('blank');
    const { el, go, fixture } = await renderShell();
    await go('/stepped');

    SteppedPage.step.set('loading');
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('main'));

    SteppedPage.step.set('ready');
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('main h1'));
  });

  it('stops waiting for a late heading once the user navigates to another page', async () => {
    LatePage.loaded.set(false);
    const { el, go, fixture } = await renderShell();
    await go('/late');
    await go('/b');
    const input = el.querySelector<HTMLInputElement>('input')!;
    input.focus();

    LatePage.loaded.set(true);
    await fixture.whenStable();

    expect(document.activeElement).toBe(input);
  });

  it('leaves focus where the user put it before a late heading renders', async () => {
    LatePage.loaded.set(false);
    const { el, go, fixture } = await renderShell();
    await go('/late');
    const link = el.querySelector<HTMLAnchorElement>('nav a')!;
    link.focus();

    LatePage.loaded.set(true);
    await fixture.whenStable();

    expect(document.activeElement).toBe(link);
  });

  it('leaves focus alone when only the query params change', async () => {
    const { el, go } = await renderShell();
    await go('/b');
    const input = el.querySelector<HTMLInputElement>('input')!;
    input.focus();
    await go('/b?q=crash');
    expect(document.activeElement).toBe(input);
  });

  it('passes the page-level axe rules: skip link, landmarks, one heading', async () => {
    const { el } = await renderShell({ id: 's1', sprintName: 'Sprint 41', fileName: 'a.json' });
    expect(el.querySelector('.skip-link')?.getAttribute('href')).toBe('#main');
    await expectNoAxeViolations(el, { page: true });
  });

  it('marks the current page link with aria-current', async () => {
    const { el, go } = await renderShell({ id: 's1', sprintName: 'Sprint 41', fileName: 'a.json' });
    await go('/import');
    const current = [...el.querySelectorAll('nav a[aria-current="page"]')].map((a) =>
      a.textContent?.trim(),
    );
    expect(current).toEqual(['Import']);
  });

  describe('error alert', () => {
    async function renderWithError() {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const shell = await renderShell();
      TestBed.inject(AppErrorHandler).handleError(new Error('boom'));
      await shell.fixture.whenStable();
      return shell;
    }

    afterEach(() => vi.restoreAllMocks());

    it('shows no alert while nothing has gone wrong', async () => {
      const { el } = await renderShell();
      expect(el.querySelector('[role="alert"]')).toBeNull();
    });

    it('shows the message of an uncaught error in an alert', async () => {
      const { el } = await renderWithError();
      expect(el.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong');
    });

    it('hides the alert and moves focus to the page heading when dismissed', async () => {
      const { el, fixture } = await renderWithError();
      el.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
      await fixture.whenStable();

      expect(el.querySelector('[role="alert"]')).toBeNull();
      expect(document.activeElement?.textContent).toBe('Page A');
    });

    it('moves focus to <main> on dismiss when the page has no heading yet', async () => {
      LatePage.loaded.set(false);
      const { el, fixture, go } = await renderWithError();
      await go('/late');
      el.querySelector<HTMLButtonElement>('[role="alert"] button')!.focus();
      el.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
      await fixture.whenStable();

      expect(document.activeElement).toBe(el.querySelector('main'));
    });

    it('passes the page-level axe rules while the alert shows', async () => {
      const { el } = await renderWithError();
      await expectNoAxeViolations(el, { page: true });
    });
  });
});
