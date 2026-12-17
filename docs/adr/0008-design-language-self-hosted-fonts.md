# 0008 — Design language and self-hosted fonts

- Status: Accepted
- Date: 2026-12-17

## Context

The first UI was a functional proof of concept: system fonts, light theme, little hierarchy. The dashboard is
read at a glance (is this sprint healthy?), so the numbers and the severity have to dominate the page. AGENTS.md
forbids UI libraries without an ADR and any network call with user data; web fonts from a CDN would be a
third-party request on every page load.

## Decision

- One dark "pit wall" theme, defined only as CSS custom properties in `src/styles.scss`: surfaces
  (`--bg`, `--surface`, `--surface-2`, `--border*`), text, one signal accent (`--accent`, lime), severity
  colours (`--sev-ok`, `--sev-warning`, `--sev-critical`), spacing, radius and easing. Components use the
  tokens, never raw colours.
- Typography: a condensed variable display face for headings and big metric numbers (Archivo, width axis
  62–125 %), a mono face for labels, table heads and data (JetBrains Mono). Both are self-hosted through
  `@fontsource-variable/*` packages listed in `angular.json` `styles`, so the fonts ship with the bundle and no
  request leaves the origin.
- Severity is shown by a coloured top bar on each check card and by the text label of `app-severity-badge`,
  never by colour alone. Motion is limited to short entrance and hover transitions plus a three-beat pulse on the critical
  badge; all of it is switched off under `prefers-reduced-motion`.
- No component or chart library: the existing SVG charts and native controls are restyled.

## Consequences

- The look lives in one file of tokens and base styles; page SCSS stays under the 4 kB component budget.
- Two new runtime dependencies (font files only, OFL licensed), about 130 kB of woff2 for the Latin subsets; the browser fetches only the
  subsets a page uses.
- Dark only for now: a light theme means a second token set behind `prefers-color-scheme`, not new component
  styles.
- Contrast must be re-checked when tokens change; jsdom cannot compute colour contrast, so it is checked in the
  browser (see the browser-mode test idea in the architecture audit).
- `public/contours.svg` (shell background) has the accent colour baked in; regenerate it when `--accent`
  changes.
