import axe from 'axe-core';

/**
 * jsdom gaps axe trips over, filled with what a browser answers for "nothing there". Set here, not in
 * a global setup, because only specs that run axe need them.
 * - `getContext`: jsdom has no canvas and logs "Not implemented" on every call; null is what a browser
 *   returns for an unsupported context. The one rule that needs a canvas is off (NO_CANVAS_RULES).
 * - `elementFromPoint` / `elementsFromPoint`: missing in jsdom. axe's open-modal check uses them, and
 *   without them page-has-heading-one and landmark-one-main end in an error instead of a result.
 */
HTMLCanvasElement.prototype.getContext = (() =>
  null) as typeof HTMLCanvasElement.prototype.getContext;
Document.prototype.elementFromPoint ??= () => null;
Document.prototype.elementsFromPoint ??= () => [];

/**
 * Rules jsdom cannot evaluate: it has no layout or rendering engine, so every element has a zero-size
 * box and no painted colours. Running them would only produce false passes or "incomplete" results.
 * Contrast is checked by hand against the tokens in src/styles.scss (see the a11y notes in
 * docs/ARCHITECTURE.md) and in the browser walkthrough.
 */
const NO_LAYOUT_RULES = [
  'color-contrast', // needs painted foreground/background colours
  'color-contrast-enhanced', // AAA variant of the above
  'link-in-text-block', // compares rendered colours of a link and the text around it
  'target-size', // needs element boxes
  'scrollable-region-focusable', // needs scroll sizes
];

/**
 * Rules that draw text on a <canvas>, which jsdom lacks. label-content-name-mismatch (WCAG 2.5.3)
 * measures glyphs to skip icon fonts. Checked by hand: the only control with both visible text and
 * an aria-label is a stored import's "Delete" button, named "Delete import …", which starts with it.
 */
const NO_CANVAS_RULES = ['label-content-name-mismatch'];

/**
 * Page-level rules: they hold for the whole document (one <main>, one <h1>, all content in
 * landmarks, a skip link), so they only make sense where the shell is rendered.
 */
const PAGE_RULES = ['region', 'landmark-one-main', 'page-has-heading-one', 'bypass'];

/**
 * Rules about the <html>/<head> of the test document. That is jsdom's document, not src/index.html
 * (which has lang="en" and a <title>; route titles come from app.routes.ts), so they never apply.
 */
const TEST_DOCUMENT_RULES = ['document-title', 'html-has-lang', 'html-lang-valid'];

export interface AxeCheckOptions {
  /**
   * True when `root` holds the whole app (shell included): page-level rules apply and axe runs on
   * the whole document, because it silently skips page-level rules for an element context.
   * TestBed removes earlier fixtures from the body, so the document holds only this render.
   */
  readonly page?: boolean;
}

/** Runs axe-core (WCAG 2.x A/AA + best practices) on a rendered element; fails with the violations. */
export async function expectNoAxeViolations(
  root: Element,
  { page = false }: AxeCheckOptions = {},
): Promise<void> {
  const disabled = [
    ...NO_LAYOUT_RULES,
    ...NO_CANVAS_RULES,
    ...TEST_DOCUMENT_RULES,
    ...(page ? [] : PAGE_RULES),
  ];
  const results = await axe.run(page ? root.ownerDocument : root, {
    runOnly: {
      type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    },
    rules: Object.fromEntries(disabled.map((id) => [id, { enabled: false }])),
    resultTypes: ['violations', 'incomplete'],
  });
  const report = results.violations.flatMap((violation) =>
    violation.nodes.map(
      (node) => `${violation.id} (${violation.impact}): ${violation.help}\n  ${node.html}`,
    ),
  );
  // A rule that throws ends up "incomplete", not violated; fail instead of silently skipping it.
  const crashed = results.incomplete.filter((result) =>
    result.nodes.some((node) => node.none.some((check) => check.id === 'error-occurred')),
  );
  report.push(...crashed.map((result) => `${result.id}: axe could not run this rule in jsdom`));
  if (report.length > 0) {
    throw new Error(`axe-core found ${report.length} violation(s):\n${report.join('\n')}`);
  }
}
