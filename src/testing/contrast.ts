// Contrast check for browser specs (*.browser.spec.ts): needs real layout and painted colours.
import axe from 'axe-core';
import { expect } from 'vitest';

/** The fonts src/styles.scss sets; contrast is measured with the glyphs the app really draws. */
const APP_FONTS = ['Archivo Variable', 'JetBrains Mono Variable'];

/**
 * The colour rules jsdom cannot run (see src/testing/axe.ts). AA only: `color-contrast-enhanced`
 * is AAA, which the app does not target.
 */
const CONTRAST_RULES = ['color-contrast', 'link-in-text-block'];

/**
 * axe skips some text by default and reports it as "incomplete"; check it instead:
 * - `ignoreLength: true` → measure one-character text too (chart axis numbers, counts);
 * - `ignoreUnicode: false` → measure symbol-only text too (arrows, the details "+" marker);
 * - `ignorePseudo: true` → don't give up on elements with a ::before / ::after. In this app those are
 *   decoration next to text, never behind it: nav underline, card top stripe, badge dot, details
 *   marker. A pseudo-element painted behind text would need its own check.
 */
const CONTRAST_OPTIONS = { ignoreLength: true, ignoreUnicode: false, ignorePseudo: true };

/** `checks` is a run option axe supports (merged over the check's defaults) but does not type. */
const RUN_OPTIONS: axe.RunOptions & { checks: Record<string, { options: object }> } = {
  runOnly: { type: 'rule', values: CONTRAST_RULES },
  checks: { 'color-contrast': { options: CONTRAST_OPTIONS } },
  resultTypes: ['violations', 'incomplete'],
  // Incomplete SVG text is measured by svgTextContrast, which needs the element itself.
  elementRef: true,
};

/**
 * The shell's backdrop (src/app/core/layout/shell.scss) is `--bg` under a radial accent glow (6 % at
 * its peak) and contour lines (1.2 px hairlines, accent at 7 % opacity). axe cannot read text
 * colours against an image or a gradient and gives up ("incomplete"). For the check the backdrop is
 * replaced by its lightest area, the glow's peak: text drawn straight on the backdrop is light on
 * dark, so that is its worst case. (Dark `--on-accent` text sits on its own opaque accent or
 * severity fill, which the backdrop does not reach.) The hairlines are left out: they cross a glyph along a line, not
 * the area around the letters that contrast is measured against. (Stacked on the peak they would
 * take the critical badge from 4.9 to 4.1 : 1 on those few pixels.)
 */
const WORST_CASE_BACKDROP = `app-shell {
  background: color-mix(in srgb, var(--accent) 6%, var(--bg)) !important;
}`;

/**
 * Waits until the page looks as a user sees it: self-hosted fonts loaded and every animation and
 * transition at its end state (`rise` fades a page in from opacity 0, and axe reads a half-faded
 * page as low contrast). Finite animations are finished rather than waited for.
 */
export async function settlePage(doc: Document = document): Promise<void> {
  await Promise.all(APP_FONTS.map((family) => doc.fonts.load(`1em "${family}"`)));
  await doc.fonts.ready;
  const missing = APP_FONTS.filter((family) => !doc.fonts.check(`1em "${family}"`));
  expect(missing, 'fonts that did not load').toEqual([]);
  for (const animation of doc.getAnimations()) {
    animation.finish();
  }
}

/**
 * Runs axe's contrast rules (WCAG 1.4.3, 1.4.1 for links in text) on the whole document after
 * {@link settlePage}. Fails on violations, and on "incomplete" results too: those are elements axe
 * could not decide, which would otherwise pass unchecked. The one kind axe never decides, text in
 * an SVG chart, is measured here instead ({@link svgTextContrast}).
 */
export async function expectReadableContrast(doc: Document = document): Promise<void> {
  await settlePage(doc);
  const backdrop = doc.createElement('style');
  backdrop.textContent = WORST_CASE_BACKDROP;
  doc.head.append(backdrop);
  try {
    const results = await axe.run(doc, RUN_OPTIONS);
    expect(
      results.passes.length + results.violations.length,
      'axe checked nothing',
    ).toBeGreaterThan(0);
    const report = [
      ...results.violations.flatMap((result) =>
        result.nodes.map((node) => describeNode('violation', result, node)),
      ),
      ...results.incomplete.flatMap((result) =>
        result.nodes.flatMap((node) => {
          const element = node.element;
          if (element instanceof SVGTextElement) {
            const ratio = svgTextContrast(element);
            return ratio >= AA_TEXT ? [] : [describeSvgText(node, element, ratio)];
          }
          return [describeNode('incomplete', result, node)];
        }),
      ),
    ];
    expect(report, report.join('\n')).toEqual([]);
  } finally {
    backdrop.remove();
  }
}

/** WCAG 1.4.3 minimum for normal-size text; chart labels are small, so the large-text 3 : 1 never applies. */
const AA_TEXT = 4.5;

function describeNode(kind: string, result: axe.Result, node: axe.NodeResult): string {
  const why = [...node.any, ...node.all, ...node.none]
    .map((check) => check.message)
    .filter(Boolean)
    .join('; ');
  return `${kind} ${result.id}: ${node.target.join(' ')}\n  ${why}`;
}

function describeSvgText(node: axe.NodeResult, element: SVGTextElement, ratio: number): string {
  const text = element.textContent?.trim();
  return `svg text: ${node.target.join(' ')} "${text}"\n  contrast ${ratio.toFixed(2)} : 1, needs ${AA_TEXT}`;
}

/**
 * Contrast of an SVG `<text>` against what is painted behind its chart. axe reports every such text
 * as "incomplete" (the <svg> counts as an image to it). The app's charts draw text only on the
 * chart's own transparent background, beside bars, lines and points, never on top of them, so the
 * background is the stack of HTML backgrounds under the <svg>, composited from the first opaque one.
 */
export function svgTextContrast(text: SVGTextElement): number {
  const svg = text.ownerSVGElement!;
  // Every ancestor's opacity fades the text, HTML ones included (a faded card). Applying it to the
  // text alone, not to the backgrounds inside that ancestor too, errs on the strict side.
  let opacity = Number(getComputedStyle(text).fillOpacity);
  for (let el: Element | null = text; el; el = el.parentElement) {
    opacity *= Number(getComputedStyle(el).opacity);
  }
  const fill = withAlpha(toRgba(getComputedStyle(text).fill), opacity);
  const background = backgroundBehind(svg);
  return contrastRatio(composite(fill, background), background);
}

type Rgba = readonly [r: number, g: number, b: number, a: number];

function backgroundBehind(element: Element): Rgba {
  const layers: Rgba[] = [];
  for (let el: Element | null = element; el; el = el.parentElement) {
    const colour = toRgba(getComputedStyle(el).backgroundColor);
    if (colour[3] > 0) layers.push(colour);
    if (colour[3] === 1) break;
  }
  // The page canvas is the last layer; the html element carries --bg in this app.
  return layers.reduceRight<Rgba>((under, over) => composite(over, under), [255, 255, 255, 1]);
}

let probe: CanvasRenderingContext2D | null = null;

/** Any CSS colour (rgb(), color(srgb …), named…) as 0–255 channels and 0–1 alpha, via a 1 px canvas. */
function toRgba(css: string): Rgba {
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return a === 0 ? [0, 0, 0, 0] : [r, g, b, a / 255];
}

function withAlpha([r, g, b, a]: Rgba, opacity: number): Rgba {
  return [r, g, b, a * opacity];
}

function composite([r, g, b, a]: Rgba, under: Rgba): Rgba {
  const mix = (top: number, bottom: number) => top * a + bottom * (1 - a);
  return [mix(r, under[0]), mix(g, under[1]), mix(b, under[2]), 1];
}

function luminance([r, g, b]: Rgba): number {
  const linear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrastRatio(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
