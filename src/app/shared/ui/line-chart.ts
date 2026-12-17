import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  signal,
  viewChildren,
} from '@angular/core';

export interface LineChartPoint {
  readonly label: string;
  readonly value: number;
}

export interface LineChartDot {
  readonly x: number;
  readonly y: number;
}

export interface LineChartGeometry {
  readonly dots: readonly LineChartDot[];
  /** SVG path `d`; a single point gives a lone move-to (the dot carries it). */
  readonly path: string;
  /** Value at the top / bottom of the plot area. */
  readonly yTop: number;
  readonly yBottom: number;
}

export interface PlotBox {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const BOX: PlotBox = { width: 320, height: 120, left: 32, right: 12, top: 16, bottom: 12 };

/**
 * Maps values into the plot box. The y-axis starts at 0 (or the lowest negative value) so small changes
 * are not blown up; all-equal values (e.g. all zero) still get a span of 1.
 */
export function lineChartGeometry(
  values: readonly number[],
  box: PlotBox = BOX,
): LineChartGeometry {
  const yBottom = Math.min(0, ...values);
  const span = Math.max(0, ...values) - yBottom || 1;
  const plotWidth = box.width - box.left - box.right;
  const plotHeight = box.height - box.top - box.bottom;
  const n = values.length;
  const dots = values.map((value, i) => ({
    x: n === 1 ? box.left + plotWidth / 2 : box.left + (i * plotWidth) / (n - 1),
    y: box.top + plotHeight - ((value - yBottom) * plotHeight) / span,
  }));
  const path = dots
    .map((d, i) => `${i === 0 ? 'M' : 'L'}${d.x.toFixed(1)},${d.y.toFixed(1)}`)
    .join(' ');
  return { dots, path, yTop: yBottom + span, yBottom };
}

/** Text alternative: first → last value, count, min / max. */
export function describeLine(points: readonly LineChartPoint[]): string {
  if (points.length === 0) {
    return 'No data.';
  }
  const first = points[0];
  if (points.length === 1) {
    return `${first.value} (${first.label}), 1 import.`;
  }
  const last = points[points.length - 1];
  const values = points.map((p) => p.value);
  return (
    `From ${first.value} (${first.label}) to ${last.value} (${last.label}) over ${points.length} imports; ` +
    `lowest ${Math.min(...values)}, highest ${Math.max(...values)}.`
  );
}

let nextId = 0;

/**
 * Plain SVG line chart for one metric over imports. Accessible: the SVG is a labelled group with a
 * `<title>` and `<desc>`; points are one tab stop (roving tabindex, arrow keys / Home / End) and each
 * announces "label: value". Keep a table of the values next to it for non-visual users.
 */
@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './line-chart.html',
  styleUrl: './line-chart.scss',
})
export class LineChart {
  /** Points in display order (oldest first). */
  readonly points = input.required<readonly LineChartPoint[]>();
  /** Accessible name, e.g. "Carry-over: Carried-over issues". */
  readonly chartTitle = input.required<string>();

  protected readonly box = BOX;
  protected readonly viewBox = `0 0 ${BOX.width} ${BOX.height}`;
  protected readonly labelX = BOX.left - 4;
  protected readonly axisTop = BOX.top;
  protected readonly axisBottom = BOX.height - BOX.bottom;
  protected readonly axisRight = BOX.width - BOX.right;
  private readonly uid = ++nextId;
  protected readonly titleId = `line-chart-${this.uid}-title`;
  protected readonly descId = `line-chart-${this.uid}-desc`;

  private readonly pointEls = viewChildren<ElementRef<SVGCircleElement>>('point');
  /** Index that owns the tab stop. */
  private readonly activeIndex = signal(0);
  /** Point whose value is shown (keyboard focus or mouse hover). */
  protected readonly highlighted = signal<number | null>(null);

  protected readonly geometry = computed(() =>
    lineChartGeometry(this.points().map((p) => p.value)),
  );
  protected readonly description = computed(() => describeLine(this.points()));
  protected readonly pointLabels = computed(() =>
    this.points().map((p) => `${p.label}: ${p.value}`),
  );
  /** Clamped, so a shorter new series never leaves the tab stop on a missing point. */
  protected readonly active = computed(() =>
    Math.min(this.activeIndex(), Math.max(0, this.points().length - 1)),
  );
  protected readonly tabIndexes = computed(() =>
    this.points().map((_, i) => (i === this.active() ? 0 : -1)),
  );
  protected readonly tooltip = computed(() => {
    const index = this.highlighted();
    const dot = index === null ? undefined : this.geometry().dots[index];
    const point = index === null ? undefined : this.points()[index];
    if (dot === undefined || point === undefined) {
      return null;
    }
    return { x: dot.x, y: Math.max(dot.y - 10, 6), text: String(point.value) };
  });

  /** A click also focuses a point: it takes the tab stop, as arrow keys do. */
  protected onFocus(index: number): void {
    this.activeIndex.set(index);
    this.highlighted.set(index);
  }

  protected onKeydown(event: KeyboardEvent, index: number): void {
    const last = this.points().length - 1;
    const next = (
      {
        ArrowRight: index + 1,
        ArrowUp: index + 1,
        ArrowLeft: index - 1,
        ArrowDown: index - 1,
        Home: 0,
        End: last,
      } as Partial<Record<string, number>>
    )[event.key];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    const target = Math.max(0, Math.min(last, next));
    this.activeIndex.set(target);
    this.pointEls()[target]?.nativeElement.focus();
  }
}
