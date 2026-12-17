import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface BarDatum {
  readonly label: string;
  readonly value: number;
}

const WIDTH = 480;
const VALUE_WIDTH = 40;
const ROW_HEIGHT = 28;
const BAR_HEIGHT = 18;
/** Label column grows with the longest label, within these bounds (13px text ≈ 7.5 units a char). */
const CHAR_WIDTH = 7.5;
const MIN_LABEL_WIDTH = 60;
const MAX_LABEL_WIDTH = 200;
/** Longer labels are cut with an ellipsis in the SVG; the title and the table keep the full text. */
const MAX_LABEL_CHARS = Math.floor((MAX_LABEL_WIDTH - 12) / CHAR_WIDTH);

function shortLabel(label: string): string {
  return label.length > MAX_LABEL_CHARS ? `${label.slice(0, MAX_LABEL_CHARS - 1)}…` : label;
}

let nextId = 0;

/**
 * Horizontal bar chart in plain SVG. Every bar carries its label and value as text (colour is never the
 * only signal), the SVG has a text description, and a data table is one click away.
 */
@Component({
  selector: 'app-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bar-chart.html',
  styleUrl: './bar-chart.scss',
})
export class BarChart {
  readonly data = input.required<readonly BarDatum[]>();
  readonly caption = input.required<string>();
  readonly labelHeader = input('Category');
  readonly valueHeader = input('Count');
  readonly emptyText = input('No data');

  private readonly id = nextId++;
  protected readonly captionId = `bar-chart-${this.id}-caption`;
  protected readonly descId = `bar-chart-${this.id}-desc`;
  protected readonly barHeight = BAR_HEIGHT;

  protected readonly labelWidth = computed(() => {
    const longest = Math.max(0, ...this.data().map((datum) => shortLabel(datum.label).length));
    return Math.min(MAX_LABEL_WIDTH, Math.max(MIN_LABEL_WIDTH, longest * CHAR_WIDTH + 12));
  });

  protected readonly bars = computed(() => {
    const data = this.data();
    const labelWidth = this.labelWidth();
    const barArea = WIDTH - labelWidth - VALUE_WIDTH;
    const max = Math.max(0, ...data.map((datum) => datum.value));
    return data.map((datum, index) => {
      const width = max > 0 ? (Math.max(0, datum.value) / max) * barArea : 0;
      const y = index * ROW_HEIGHT + (ROW_HEIGHT - BAR_HEIGHT) / 2;
      return {
        label: datum.label,
        shortLabel: shortLabel(datum.label),
        value: datum.value,
        y,
        width,
        textY: y + BAR_HEIGHT / 2,
        valueX: labelWidth + width + 6,
      };
    });
  });

  protected readonly viewBox = computed(
    () => `0 0 ${WIDTH} ${Math.max(1, this.bars().length) * ROW_HEIGHT}`,
  );

  protected readonly description = computed(() =>
    this.data()
      .map((datum) => `${datum.label}: ${datum.value}`)
      .join(', '),
  );
}
