import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TrendSeries } from '../../domain';
import { SnapshotStore } from '../../data-access';

const WIDTH = 240;
const HEIGHT = 80;
const PAD = 8;

interface ChartSeries {
  readonly key: string;
  readonly metric: string;
  readonly series: TrendSeries;
  readonly path: string;
  readonly dots: readonly { readonly x: number; readonly y: number }[];
  readonly label: string;
}

interface CheckGroup {
  readonly checkId: string;
  readonly charts: readonly ChartSeries[];
}

function toChart(series: TrendSeries): ChartSeries {
  const values = series.points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const n = series.points.length;
  const dots = series.points.map((p, i) => ({
    x: n === 1 ? WIDTH / 2 : PAD + (i * (WIDTH - 2 * PAD)) / (n - 1),
    y: HEIGHT - PAD - ((p.value - min) * (HEIGHT - 2 * PAD)) / span,
  }));
  const first = series.points[0];
  const last = series.points[n - 1];
  return {
    key: `${series.checkId}/${series.metric}`,
    metric: series.metric,
    series,
    path: dots.map((d, i) => `${i === 0 ? 'M' : 'L'}${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' '),
    dots,
    label: `${series.checkId} ${series.metric}: from ${first.value} (${first.label}) to ${last.value} (${last.label}), ${n} imports`,
  };
}

@Component({
  selector: 'app-trends-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './trends-page.html',
  styleUrl: './trends-page.scss',
})
export class TrendsPage {
  private readonly store = inject(SnapshotStore);

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly trends = resource({ loader: () => this.store.loadTrends() });

  protected readonly groups = computed<CheckGroup[]>(() => {
    const byCheck = new Map<string, ChartSeries[]>();
    for (const s of this.trends.value() ?? []) {
      if (s.points.length === 0) {
        continue;
      }
      const list = byCheck.get(s.checkId) ?? [];
      list.push(toChart(s));
      byCheck.set(s.checkId, list);
    }
    return [...byCheck].map(([checkId, charts]) => ({ checkId, charts }));
  });

  protected readonly importCount = computed(() =>
    Math.max(0, ...(this.trends.value() ?? []).map((s) => s.points.length)),
  );
}
