import axe from 'axe-core';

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
 * Page-level rules: they hold for the whole document (one <main>, one <h1>, all content in
 * landmarks, a skip link), so they only make sense where the shell is rendered.
 */
const PAGE_RULES = ['region', 'landmark-one-main', 'page-has-heading-one', 'bypass'];

export interface AxeCheckOptions {
  /** True when `root` is the whole app (shell included), so page-level rules apply. */
  readonly page?: boolean;
}

/** Runs axe-core (WCAG 2.x A/AA + best practices) on a rendered element; fails with the violations. */
export async function expectNoAxeViolations(
  root: Element,
  { page = false }: AxeCheckOptions = {},
): Promise<void> {
  const disabled = page ? NO_LAYOUT_RULES : [...NO_LAYOUT_RULES, ...PAGE_RULES];
  const results = await axe.run(root, {
    runOnly: {
      type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    },
    rules: Object.fromEntries(disabled.map((id) => [id, { enabled: false }])),
    resultTypes: ['violations'],
  });
  const report = results.violations.flatMap((violation) =>
    violation.nodes.map(
      (node) => `${violation.id} (${violation.impact}): ${violation.help}\n  ${node.html}`,
    ),
  );
  if (report.length > 0) {
    throw new Error(`axe-core found ${report.length} violation(s):\n${report.join('\n')}`);
  }
}
