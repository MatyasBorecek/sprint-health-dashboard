import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BarChart, BarDatum } from './bar-chart';
import { expectNoAxeViolations } from '../../../testing/axe';

function render(data: readonly BarDatum[], emptyText?: string) {
  const fixture = TestBed.createComponent(BarChart);
  fixture.componentRef.setInput('data', data);
  fixture.componentRef.setInput('caption', 'Bug root causes');
  if (emptyText !== undefined) fixture.componentRef.setInput('emptyText', emptyText);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const texts = (el: HTMLElement, selector: string) =>
  [...el.querySelectorAll(selector)].map((node) => node.textContent?.trim());

describe('BarChart', () => {
  const data: BarDatum[] = [
    { label: 'spec', value: 4 },
    { label: 'code', value: 2 },
    { label: 'env', value: 0 },
  ];

  it('draws one labelled bar per datum, scaled to the largest value', () => {
    const el = render(data);
    expect(texts(el, 'svg text.label')).toEqual(['spec', 'code', 'env']);
    expect(texts(el, 'svg text.value')).toEqual(['4', '2', '0']);
    const widths = [...el.querySelectorAll('svg rect.bar')].map((rect) =>
      Number(rect.getAttribute('width')),
    );
    expect(widths[0]).toBeGreaterThan(0);
    expect(widths[1]).toBeCloseTo(widths[0] / 2);
    expect(widths[2]).toBe(0);
  });

  it('labels the svg with the caption and describes the values in text', () => {
    const el = render(data);
    const svg = el.querySelector('svg')!;
    const caption = el.querySelector('figcaption')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-labelledby')).toBe(caption.id);
    expect(caption.textContent?.trim()).toBe('Bug root causes');
    const desc = el.querySelector(`#${svg.getAttribute('aria-describedby')}`);
    expect(desc?.textContent).toBe('spec: 4, code: 2, env: 0');
  });

  it('offers the same data as a table with row and column headers', () => {
    const el = render(data);
    expect(texts(el, 'table thead th')).toEqual(['Category', 'Count']);
    expect(texts(el, 'table tbody th[scope=row]')).toEqual(['spec', 'code', 'env']);
    expect(texts(el, 'table tbody td')).toEqual(['4', '2', '0']);
  });

  it('draws zero-width bars when every value is zero', () => {
    const el = render([
      { label: 'a', value: 0 },
      { label: 'b', value: 0 },
    ]);
    const widths = [...el.querySelectorAll('svg rect.bar')].map((rect) =>
      rect.getAttribute('width'),
    );
    expect(widths).toEqual(['0', '0']);
  });

  it('shows the empty text instead of a chart when there is no data', () => {
    const el = render([], 'No bugs in this sprint');
    expect(el.querySelector('svg')).toBeNull();
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('.empty')?.textContent?.trim()).toBe('No bugs in this sprint');
    expect(el.querySelector('figcaption')?.textContent?.trim()).toBe('Bug root causes');
  });

  it('cuts a very long label in the chart but keeps it whole in the tooltip and table', () => {
    const long = 'a root cause label far too long for the label column';
    const el = render([{ label: long, value: 1 }]);
    const shown = el.querySelector('svg text.label')!.textContent!.trim();
    expect(shown.endsWith('…')).toBe(true);
    expect(shown.length).toBeLessThan(long.length);
    expect(el.querySelector('svg g title')?.textContent).toBe(`${long}: 1`);
    expect(texts(el, 'table tbody th[scope=row]')).toEqual([long]);
  });

  it('keeps the label column inside the chart for long labels', () => {
    const el = render([{ label: 'x'.repeat(60), value: 1 }]);
    const rectX = Number(el.querySelector('svg rect.bar')!.getAttribute('x'));
    const labelX = Number(el.querySelector('svg text.label')!.getAttribute('x'));
    expect(labelX).toBeGreaterThan(0);
    expect(rectX).toBeLessThanOrEqual(200);
  });

  it('gives each instance unique ids', () => {
    const first = render(data).querySelector('figcaption')!.id;
    const second = render(data).querySelector('figcaption')!.id;
    expect(first).not.toBe(second);
  });

  it('has no axe violations with data', async () => {
    await expectNoAxeViolations(render(data));
  });

  it('has no axe violations when empty', async () => {
    await expectNoAxeViolations(render([], 'No bugs in this sprint'));
  });
});
