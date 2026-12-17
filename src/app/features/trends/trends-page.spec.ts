import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { SnapshotStore } from '../../data-access';
import { TrendSeries } from '../../domain';
import { TrendsPage } from './trends-page';

function series(checkId: string, metric: string, values: number[]): TrendSeries {
  return {
    checkId,
    metric,
    points: values.map((value, i) => ({
      snapshotId: `s${i}`,
      label: `Sprint ${i}`,
      importedAt: `2026-01-0${i + 1}T00:00:00.000Z`,
      value,
    })),
  };
}

async function render(data: TrendSeries[]) {
  TestBed.configureTestingModule({
    providers: [
      { provide: SnapshotStore, useValue: { loadTrends: vi.fn(async () => data) } },
      provideRouter([]),
    ],
  });
  const fixture = TestBed.createComponent(TrendsPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('TrendsPage', () => {
  it('renders one labelled chart per series, grouped by check', async () => {
    const el = await render([
      series('carry-over', 'count', [1, 3]),
      series('carry-over', 'points', [2, 5]),
      series('test-debt', 'count', [4, 2]),
    ]);

    expect(el.querySelector('h1')?.textContent).toBe('Trends');
    expect(el.querySelectorAll('section.check')).toHaveLength(2);
    const charts = el.querySelectorAll('svg[role="img"]');
    expect(charts).toHaveLength(3);
    expect(charts[0].getAttribute('aria-label')).toContain('carry-over count');
  });

  it('offers the values as a table', async () => {
    const el = await render([series('carry-over', 'count', [1, 3])]);

    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[1].textContent).toContain('Sprint 1');
    expect(rows[1].textContent).toContain('3');
  });

  it('shows an empty state linking to import when there is no data', async () => {
    const el = await render([]);

    expect(el.querySelector('svg')).toBeNull();
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/import');
  });

  it('notes that trends need two imports when there is only one', async () => {
    const el = await render([series('carry-over', 'count', [1])]);

    expect(el.querySelector('.note')?.textContent).toContain('at least 2 imports');
    expect(el.querySelectorAll('svg[role="img"]')).toHaveLength(1);
  });
});
