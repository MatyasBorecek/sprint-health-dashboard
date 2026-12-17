import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../../../testing/axe';
import { SnapshotStore } from '../../data-access';
import { TrendPoint, TrendSeries } from '../../domain';
import { TrendsPage } from './trends-page';

function point(i: number, value: number): TrendPoint {
  return {
    snapshotId: `s${i}`,
    label: `Sprint ${i}`,
    importedAt: `2026-01-0${i + 1}T00:00:00.000Z`,
    value,
  };
}

/** Values start at snapshot `offset` (a metric missing in older imports). */
function series(checkId: string, metric: string, values: number[], offset = 0): TrendSeries {
  return { checkId, metric, points: values.map((value, i) => point(i + offset, value)) };
}

async function render(load: () => Promise<TrendSeries[]>, { settle = true } = {}) {
  const store = { version: signal(0), loadTrends: vi.fn(load) };
  TestBed.configureTestingModule({
    providers: [{ provide: SnapshotStore, useValue: store }, provideRouter([])],
  });
  const fixture = TestBed.createComponent(TrendsPage);
  if (settle) {
    await fixture.whenStable();
  } else {
    fixture.detectChanges();
  }
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, store };
}

const renderData = (data: TrendSeries[]) => render(async () => data);

async function pick(
  fixture: { whenStable(): Promise<unknown> },
  el: HTMLElement,
  id: string,
  value: string,
) {
  const select = el.querySelector<HTMLSelectElement>(`#${id}`)!;
  select.value = value;
  select.dispatchEvent(new Event('change'));
  await fixture.whenStable();
}

const titles = (el: HTMLElement) => [...el.querySelectorAll('svg title')].map((t) => t.textContent);
const values = (el: HTMLElement) =>
  [...el.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')?.textContent);

describe('TrendsPage', () => {
  it('renders one chart per series, grouped under check titles in registry order', async () => {
    const { el } = await renderData([
      series('test-debt', 'debt', [4, 2]),
      series('carry-over', 'carriedOver', [1, 3]),
      series('carry-over', 'total', [2, 5]),
    ]);

    expect(el.querySelector('h1')?.textContent).toBe('Trends');
    expect([...el.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Test debt',
      'Carry-over',
    ]);
    expect([...el.querySelectorAll('figcaption')].map((c) => c.textContent)).toEqual([
      'Done stories without tests',
      'Carried-over issues',
      'Issues in sprint',
    ]);
    expect(titles(el)).toContain('Carry-over: Carried-over issues');
    expect(el.querySelectorAll('app-line-chart')).toHaveLength(3);
  });

  it('falls back to raw ids for a check that is no longer registered', async () => {
    const { el } = await renderData([series('retired-check', 'oldCount', [1, 2])]);

    expect(el.querySelector('h2')?.textContent).toBe('retired-check');
    expect(el.querySelector('figcaption')?.textContent).toBe('Old count');
  });

  it('offers the values as a table captioned like the chart', async () => {
    const { el } = await renderData([series('carry-over', 'carriedOver', [1, 3])]);

    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[1].textContent).toContain('Sprint 1');
    expect(rows[1].textContent).toContain('3');
    expect(el.querySelector('caption')?.textContent?.trim()).toBe(
      'Carry-over: Carried-over issues',
    );
  });

  it('shows a loading state while trends load', async () => {
    const { el } = await render(() => new Promise<TrendSeries[]>(() => undefined), {
      settle: false,
    });

    expect(el.querySelector('[role="status"]')?.textContent).toContain('Loading');
  });

  it('shows an error when trends cannot be loaded', async () => {
    const { el } = await render(async () => {
      throw new Error('db gone');
    });

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('could not be loaded');
  });

  it('shows an empty state linking to import when there is no data', async () => {
    const { el } = await renderData([]);

    expect(el.querySelector('svg')).toBeNull();
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/import');
  });

  it('notes that trends need two imports and hides the range picker when there is one', async () => {
    const { el } = await renderData([series('carry-over', 'carriedOver', [1])]);

    expect(el.querySelector('.note')?.textContent).toContain('at least 2 imports');
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelectorAll('app-line-chart')).toHaveLength(1);
  });

  describe('range picker', () => {
    const data = () => [
      series('carry-over', 'carriedOver', [1, 2, 3]),
      series('bug-root-causes', 'ui', [7], 2),
    ];

    it('defaults to all imports and lists every import as an option', async () => {
      const { el } = await renderData(data());

      const from = el.querySelector<HTMLSelectElement>('#range-from')!;
      expect(from.value).toBe('');
      expect([...from.options].map((o) => o.value)).toEqual(['', 's0', 's1', 's2']);
      expect(el.querySelector('label[for="range-from"]')?.textContent).toBe('From');
      expect(el.querySelector('label[for="range-to"]')?.textContent).toBe('To');
      expect(values(el)).toEqual(['7', '1', '2', '3']);
    });

    it('limits every chart to the chosen imports', async () => {
      const { fixture, el } = await renderData(data());

      await pick(fixture, el, 'range-from', 's1');
      await pick(fixture, el, 'range-to', 's1');

      expect(values(el)).toEqual(['2']);
      expect(titles(el)).toEqual(['Carry-over: Carried-over issues']);
    });

    it('keeps a metric that only exists in newer imports when the range reaches them', async () => {
      const { fixture, el } = await renderData(data());

      await pick(fixture, el, 'range-from', 's1');

      expect(values(el)).toEqual(['7', '2', '3']);
      expect(titles(el)).toContain('Bug root causes: Root cause: Ui');
    });

    it('limits only the end when just "to" is chosen', async () => {
      const { fixture, el } = await renderData(data());

      await pick(fixture, el, 'range-to', 's1');

      expect(el.querySelector('#range-error')).toBeNull();
      expect(values(el)).toEqual(['1', '2']);
    });

    it('rejects a range whose start is after its end and hides the charts', async () => {
      const { fixture, el } = await renderData(data());

      await pick(fixture, el, 'range-from', 's2');
      await pick(fixture, el, 'range-to', 's0');

      const error = el.querySelector('#range-error');
      expect(error?.getAttribute('role')).toBe('alert');
      expect(error?.textContent).toContain('earlier');
      const from = el.querySelector('#range-from')!;
      expect(from.getAttribute('aria-invalid')).toBe('true');
      expect(from.getAttribute('aria-describedby')).toBe('range-error');
      expect(el.querySelectorAll('app-line-chart')).toHaveLength(0);
    });

    it('recovers when the range is fixed', async () => {
      const { fixture, el } = await renderData(data());

      await pick(fixture, el, 'range-from', 's2');
      await pick(fixture, el, 'range-to', 's0');
      await pick(fixture, el, 'range-to', '');

      expect(el.querySelector('#range-error')).toBeNull();
      expect(el.querySelector('#range-from')?.getAttribute('aria-invalid')).toBe('false');
      expect(el.querySelector('#range-from')?.hasAttribute('aria-describedby')).toBe(false);
      expect(values(el)).toEqual(['7', '3']);
    });
  });

  it('reloads when the stored data changes, e.g. after a rule change or clear-all', async () => {
    let data = [series('carry-over', 'carriedOver', [1, 2])];
    const { fixture, el, store } = await render(async () => data);
    expect(values(el)).toEqual(['1', '2']);

    data = [];
    store.version.update((v) => v + 1);
    await fixture.whenStable();

    expect(store.loadTrends).toHaveBeenCalledTimes(2);
    expect(el.querySelector('svg')).toBeNull();
    expect(el.textContent).toContain('No imports yet');
  });

  it('keeps the charts, the chosen range and the focused heading while it reloads', async () => {
    let calls = 0;
    const data = [series('carry-over', 'carriedOver', [1, 2, 3])];
    const { fixture, el, store } = await render(() =>
      // The first load settles; the reload never does, so the test sees the reloading state.
      ++calls === 1 ? Promise.resolve(data) : new Promise<TrendSeries[]>(() => undefined),
    );
    await pick(fixture, el, 'range-from', 's1');
    const heading = el.querySelector<HTMLElement>('h1')!;
    heading.focus();

    store.version.update((v) => v + 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(store.loadTrends).toHaveBeenCalledTimes(2);
    expect(el.querySelector('h1')).toBe(heading);
    expect(document.activeElement).toBe(heading);
    expect(el.querySelector<HTMLSelectElement>('#range-from')?.value).toBe('s1');
    expect(values(el)).toEqual(['2', '3']);
    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
  });

  it('keeps the chosen range after the reload settles', async () => {
    const data = [series('carry-over', 'carriedOver', [1, 2, 3])];
    const { fixture, el, store } = await renderData(data);
    await pick(fixture, el, 'range-from', 's1');

    store.version.update((v) => v + 1);
    await fixture.whenStable();

    expect(store.loadTrends).toHaveBeenCalledTimes(2);
    expect(el.querySelector<HTMLSelectElement>('#range-from')?.value).toBe('s1');
    expect(values(el)).toEqual(['2', '3']);
  });

  it('re-checks the chosen range when the imports change', async () => {
    let data = [series('carry-over', 'carriedOver', [1, 2, 3])];
    const { fixture, el, store } = await render(async () => data);
    await pick(fixture, el, 'range-from', 's2');
    await pick(fixture, el, 'range-to', 's0');
    expect(el.querySelector('#range-error')).not.toBeNull();

    // The later import is deleted: "From" now points nowhere and means "earliest".
    data = [series('carry-over', 'carriedOver', [1, 2])];
    store.version.update((v) => v + 1);
    await fixture.whenStable();

    expect(el.querySelector('#range-error')).toBeNull();
    expect(values(el)).toEqual(['1']);
  });

  it('tells repeated imports of the same sprint apart by import time', async () => {
    const twice: TrendSeries = {
      checkId: 'carry-over',
      metric: 'carriedOver',
      points: [
        { ...point(0, 1), label: 'Sprint 42', importedAt: '2026-01-01T09:00:00.000Z' },
        { ...point(1, 2), label: 'Sprint 42', importedAt: '2026-01-02T15:30:00.000Z' },
      ],
    };
    const { el } = await renderData([twice]);

    const rows = [...el.querySelectorAll('tbody th')].map((th) => th.textContent?.trim());
    const dots = [...el.querySelectorAll('circle.point')].map((c) => c.getAttribute('aria-label'));
    const options = [...el.querySelectorAll('#range-from option')].map((o) =>
      o.textContent?.trim(),
    );
    expect(new Set(rows).size).toBe(2);
    expect(rows.every((r) => r?.startsWith('Sprint 42 ('))).toBe(true);
    expect(new Set(dots).size).toBe(2);
    expect(options.slice(1)).toEqual(rows);
  });

  it('plots all-zero values without errors', async () => {
    const { el } = await renderData([series('test-debt', 'debt', [0, 0, 0])]);

    expect(el.querySelectorAll('circle.point')).toHaveLength(3);
    expect(el.querySelector('desc')?.textContent).toContain('lowest 0, highest 0');
  });

  describe('accessibility', () => {
    it('has no axe violations with charts and the range picker', async () => {
      const { el } = await renderData([
        series('carry-over', 'carriedOver', [1, 2, 3]),
        series('test-debt', 'debt', [0, 2, 1]),
      ]);
      await expectNoAxeViolations(el);
    });

    it('has no axe violations with an invalid range', async () => {
      const { fixture, el } = await renderData([series('carry-over', 'carriedOver', [1, 2, 3])]);
      await pick(fixture, el, 'range-from', 's2');
      await pick(fixture, el, 'range-to', 's0');
      await expectNoAxeViolations(el);
    });

    it('has no axe violations in the empty state', async () => {
      const { el } = await renderData([]);
      await expectNoAxeViolations(el);
    });

    it('has no axe violations in the error state', async () => {
      const { el } = await render(async () => {
        throw new Error('db gone');
      });
      await expectNoAxeViolations(el);
    });
  });
});
