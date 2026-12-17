import { formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  resource,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';
import { settledView } from '../../core/resource/settled-view';
import { SnapshotStore } from '../../data-access';
import {
  TrendRange,
  filterTrendRange,
  groupTrends,
  isTrendRangeValid,
  trendSnapshots,
} from '../../domain';
import { LineChart } from '../../shared/ui';

interface RangeValue {
  /** Snapshot id; '' = earliest import. */
  readonly from: string;
  /** Snapshot id; '' = latest import. */
  readonly to: string;
}

function toRange({ from, to }: RangeValue): TrendRange {
  return { from: from || null, to: to || null };
}

function sameRange(a: TrendRange, b: TrendRange): boolean {
  return a.from === b.from && a.to === b.to;
}

@Component({
  selector: 'app-trends-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LineChart, ReactiveFormsModule, RouterLink],
  templateUrl: './trends-page.html',
  styleUrl: './trends-page.scss',
})
export class TrendsPage {
  private readonly store = inject(SnapshotStore);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly locale = inject(LOCALE_ID);

  /**
   * Keyed on the store version, defensively: no write happens while this page is mounted today
   * (writes are on the import screen), but a later one must not leave stale trends on screen.
   */
  private readonly trends = resource({
    params: () => this.store.version(),
    loader: () => this.store.loadTrends(),
  });
  /** What the template shows; a reload keeps the chart and the chosen range on screen. */
  protected readonly view = settledView(this.trends, () => null);

  /**
   * "Sprint 42 (12/17/26, 6:58 PM)": the same sprint is often imported more than once, so the
   * import time tells points, rows and options apart.
   */
  private importName(label: string, importedAt: string): string {
    return `${label} (${formatDate(importedAt, 'short', this.locale)})`;
  }

  /** Every import in the data, oldest first: the range picker's options. */
  protected readonly snapshots = computed(() =>
    trendSnapshots(this.view().value ?? []).map((s) => ({
      ...s,
      name: this.importName(s.label, s.importedAt),
    })),
  );
  protected readonly importCount = computed(() => this.snapshots().length);

  protected readonly rangeForm = this.fb.group({ from: '', to: '' });

  private readonly range = toSignal(
    this.rangeForm.valueChanges.pipe(
      map(() => toRange(this.rangeForm.getRawValue())),
      distinctUntilChanged(sameRange),
    ),
    { initialValue: toRange(this.rangeForm.getRawValue()) },
  );

  /** Derived from the data too, so it stays right if the imports change under a chosen range. */
  protected readonly rangeInvalid = computed(
    () => !isTrendRangeValid(this.snapshots(), this.range()),
  );
  protected readonly rangeErrorId = computed(() => (this.rangeInvalid() ? 'range-error' : null));

  /** Invalid range → no groups (filterTrendRange returns nothing). */
  protected readonly groups = computed(() =>
    groupTrends(filterTrendRange(this.view().value ?? [], this.range())).map((group) => ({
      ...group,
      charts: group.charts.map((chart) => ({
        key: chart.key,
        label: chart.label,
        title: `${group.title}: ${chart.label}`,
        points: chart.series.points.map((p) => ({
          snapshotId: p.snapshotId,
          label: this.importName(p.label, p.importedAt),
          value: p.value,
        })),
      })),
    })),
  );
}
