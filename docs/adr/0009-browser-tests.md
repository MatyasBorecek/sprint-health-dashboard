# 0009 — Browser-mode tests beside the jsdom suite

- Status: Accepted
- Date: 2026-12-17

## Context

The unit and integration specs run in jsdom (`npm run test:ci`, gated by coverage in `npm run verify`). jsdom
paints nothing and has no Web Worker or real IndexedDB, so three things had no automated check: colour
contrast of the dark design tokens (ADR 0008 asks for a re-check when a token changes), the real
`jira-parser.worker.ts` bundle that parses big exports (ADR 0007), and whether an import is still there after
a reload. `@angular/build:unit-test` can run Vitest in a real browser through Playwright. That needs two dev
dependencies (`@vitest/browser-playwright`, `playwright`) and a Chromium binary of about 100 MB, which
Playwright downloads from its CDN. `verify` today needs nothing beyond `npm ci` and no network after it.

## Decision

Add a second test target, `test-browser` in `angular.json`, run by `npm run test:browser`: Vitest browser
mode in headless Chromium for `src/**/*.browser.spec.ts` only (the jsdom target excludes them). Install the
browser explicitly with `npm run test:browser:install` (`playwright install --only-shell chromium`); nothing
downloads it as a side effect of `npm install` or a test run. Keep the suite out of `npm run verify`, so the
definition of done stays offline and binary-free, and run it as its own CI step after `verify`, which
installs the browser explicitly. The suite holds only what jsdom cannot check: axe `color-contrast` and
`link-in-text-block` on every screen, the real worker on a big synthetic export, and an IndexedDB round trip
across a restarted app. Fixtures stay synthetic (`src/testing`, project `SHD`).

## Consequences

- A token change that breaks contrast fails CI instead of relying on the hand-kept table in
  ARCHITECTURE.md; the table now records what the check measures rather than replacing it.
- A worker that stops building or loading fails CI (the worker chunk is served by a small redirect plugin
  in `vitest-browser.config.ts`, because spec modules are served from their source path, not the build root).
- Locally, `npm run verify` can be green while `npm run test:browser` is red: run both before touching
  tokens, styles, the worker or the stores. CI runs both.
- Two more dev dependencies and a browser binary outside `node_modules`; Playwright and Vitest versions must
  move together.
- Browser specs are slower (seconds per screen) and do not count towards the coverage gate.
- The contrast check replaces the shell's gradient and contour backdrop by its lightest flat colour, because
  axe cannot measure text on a gradient, and it measures SVG chart text itself, because axe treats an `<svg>`
  as an image. Those two rules live in `src/testing/contrast.ts` and must change with the shell or the charts.
