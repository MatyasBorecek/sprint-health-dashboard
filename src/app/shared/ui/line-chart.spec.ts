import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LineChart, LineChartPoint, PlotBox, describeLine, lineChartGeometry } from './line-chart';
import { expectNoAxeViolations } from '../../../testing/axe';

const BOX: PlotBox = { width: 100, height: 60, left: 0, right: 0, top: 0, bottom: 0 };

describe('lineChartGeometry', () => {
  it('spreads points across the width and puts 0 at the bottom', () => {
    const g = lineChartGeometry([0, 5, 10], BOX);
    expect(g.dots).toEqual([
      { x: 0, y: 60 },
      { x: 50, y: 30 },
      { x: 100, y: 0 },
    ]);
    expect(g.path).toBe('M0.0,60.0 L50.0,30.0 L100.0,0.0');
    expect(g).toMatchObject({ yTop: 10, yBottom: 0 });
  });

  it('centres a single point and draws no line segment', () => {
    const g = lineChartGeometry([4], BOX);
    expect(g.dots).toEqual([{ x: 50, y: 0 }]);
    expect(g.path).toBe('M50.0,0.0');
  });

  it('keeps all-zero values on the baseline with a span of 1', () => {
    const g = lineChartGeometry([0, 0], BOX);
    expect(g.dots.map((d) => d.y)).toEqual([60, 60]);
    expect(g).toMatchObject({ yTop: 1, yBottom: 0 });
  });

  it('extends the axis below zero for negative values', () => {
    const g = lineChartGeometry([-2, 2], BOX);
    expect(g).toMatchObject({ yTop: 2, yBottom: -2 });
    expect(g.dots.map((d) => d.y)).toEqual([60, 0]);
  });

  it('returns no dots and an empty path for no values', () => {
    expect(lineChartGeometry([], BOX)).toMatchObject({ dots: [], path: '' });
  });
});

describe('describeLine', () => {
  it('describes first, last, count and extremes', () => {
    expect(
      describeLine([
        { label: 'S1', value: 3 },
        { label: 'S2', value: 7 },
        { label: 'S3', value: 1 },
      ]),
    ).toBe('From 3 (S1) to 1 (S3) over 3 imports; lowest 1, highest 7.');
  });

  it('describes a single point', () => {
    expect(describeLine([{ label: 'S1', value: 3 }])).toBe('3 (S1), 1 import.');
  });

  it('says there is no data for no points', () => {
    expect(describeLine([])).toBe('No data.');
  });
});

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LineChart],
  template: `<app-line-chart [points]="points()" chartTitle="Carry-over: Carried-over issues" />`,
})
class Host {
  readonly points = signal<readonly LineChartPoint[]>([
    { label: 'S1', value: 1 },
    { label: 'S2', value: 4 },
    { label: 'S3', value: 2 },
  ]);
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const circles = () => [...el.querySelectorAll<SVGCircleElement>('circle.point')];
  return { fixture, el, circles };
}

function key(target: Element, k: string) {
  const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe('LineChart', () => {
  it('names the chart with an SVG title and describes it', async () => {
    const { el } = await render();
    const svg = el.querySelector('svg')!;
    const title = el.querySelector('title')!;
    const desc = el.querySelector('desc')!;

    expect(svg.getAttribute('role')).toBe('group');
    expect(svg.getAttribute('aria-labelledby')).toBe(title.id);
    expect(svg.getAttribute('aria-describedby')).toBe(desc.id);
    expect(title.textContent).toBe('Carry-over: Carried-over issues');
    expect(desc.textContent).toContain('From 1 (S1) to 2 (S3) over 3 imports');
  });

  it('gives each chart unique title and desc ids', async () => {
    const first = await render();
    const second = await render();
    expect(first.el.querySelector('title')!.id).not.toBe(second.el.querySelector('title')!.id);
  });

  it('labels each point with its import and value', async () => {
    const { circles } = await render();
    expect(circles().map((c) => c.getAttribute('aria-label'))).toEqual(['S1: 1', 'S2: 4', 'S3: 2']);
  });

  it('makes only the first point a tab stop', async () => {
    const { circles } = await render();
    expect(circles().map((c) => c.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
  });

  it('moves focus between points with arrow keys, Home and End', async () => {
    const { fixture, circles } = await render();
    const [first, second, third] = circles();

    first.focus();
    expect(key(first, 'ArrowRight').defaultPrevented).toBe(true);
    await fixture.whenStable();
    expect(document.activeElement).toBe(second);
    expect(circles().map((c) => c.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);

    key(second, 'End');
    await fixture.whenStable();
    expect(document.activeElement).toBe(third);

    key(third, 'ArrowRight');
    await fixture.whenStable();
    expect(document.activeElement).toBe(third);

    key(third, 'Home');
    await fixture.whenStable();
    expect(document.activeElement).toBe(first);

    key(first, 'ArrowLeft');
    await fixture.whenStable();
    expect(document.activeElement).toBe(first);
  });

  it('ignores other keys', async () => {
    const { circles } = await render();
    expect(key(circles()[0], 'Tab').defaultPrevented).toBe(false);
  });

  it('shows the value of the focused point and hides it on blur', async () => {
    const { fixture, el, circles } = await render();
    circles()[1].dispatchEvent(new FocusEvent('focus'));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')?.textContent?.trim()).toBe('4');

    circles()[1].dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')).toBeNull();
  });

  it('moves the tab stop to a point focused by a click', async () => {
    const { fixture, circles } = await render();
    circles()[2].dispatchEvent(new FocusEvent('focus'));
    await fixture.whenStable();
    expect(circles().map((c) => c.getAttribute('tabindex'))).toEqual(['-1', '-1', '0']);
  });

  it('shows the value of a point under the mouse', async () => {
    const { fixture, el, circles } = await render();
    circles()[2].dispatchEvent(new MouseEvent('mouseenter'));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')?.textContent?.trim()).toBe('2');

    circles()[2].dispatchEvent(new MouseEvent('mouseleave'));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')).toBeNull();
  });

  it('does not put a native title tooltip on the host element', async () => {
    const { el } = await render();
    expect(el.querySelector('app-line-chart')!.hasAttribute('title')).toBe(false);
  });

  it('keeps a valid tab stop when the series gets shorter', async () => {
    const { fixture, circles } = await render();
    key(circles()[0], 'End');
    await fixture.whenStable();

    fixture.componentInstance.points.set([{ label: 'S1', value: 1 }]);
    await fixture.whenStable();
    expect(circles().map((c) => c.getAttribute('tabindex'))).toEqual(['0']);
  });

  it('renders a single point without breaking', async () => {
    const { fixture, el, circles } = await render();
    fixture.componentInstance.points.set([{ label: 'S1', value: 0 }]);
    await fixture.whenStable();
    expect(circles()).toHaveLength(1);
    expect(el.querySelector('desc')?.textContent).toBe('0 (S1), 1 import.');
  });

  it('has no axe violations', async () => {
    const { el } = await render();
    await expectNoAxeViolations(el);
  });
});
