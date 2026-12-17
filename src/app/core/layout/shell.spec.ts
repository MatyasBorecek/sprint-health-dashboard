import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { SnapshotStore } from '../../data-access';
import { Shell } from './shell';

@Component({ template: '<h1 tabindex="-1">Page A</h1>' })
class PageA {}

@Component({ template: '<h1 tabindex="-1">Page B</h1><input aria-label="Filter" />' })
class PageB {}

async function renderShell() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'a', component: PageA },
        { path: 'b', component: PageB },
      ]),
      { provide: SnapshotStore, useValue: { latest: signal(null) } },
    ],
  });
  const fixture = TestBed.createComponent(Shell);
  const router = TestBed.inject(Router);
  const go = async (url: string) => {
    await router.navigateByUrl(url);
    await fixture.whenStable();
  };
  await go('/a');
  return { el: fixture.nativeElement as HTMLElement, go };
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

  it('leaves focus alone when only the query params change', async () => {
    const { el, go } = await renderShell();
    await go('/b');
    const input = el.querySelector<HTMLInputElement>('input')!;
    input.focus();
    await go('/b?q=crash');
    expect(document.activeElement).toBe(input);
  });
});
