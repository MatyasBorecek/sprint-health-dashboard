# Roadmap

Work queue in small vertical slices. Each slice ends green on `npm run verify` and is small enough for one
agent session. Take the first unchecked slice, keep it to its scope, tick it in the same commit.

## M0 — Foundation ✅

- [x] Angular 21 workspace: standalone, zoneless, strict, Vitest, angular-eslint, Prettier (upgraded to 22, ADR 0010)
- [x] Domain contracts (`src/app/domain/model`)
- [x] Import: Jira JSON + CSV parsers, synthetic fixtures, `public/samples`
- [x] Domain: health checks v1, report builder, trends builder
- [x] Data access: IndexedDB schema, repositories, `CLOCK` / `ID_GENERATOR`
- [x] Architecture guard, hooks, AI tooling (`AGENTS.md`, `.claude/`)
- [x] App shell + lazy routes with walking-skeleton screens

## M1 — Import screen

The walking skeleton (M0) already has a basic version of every screen; the slices below finish them.

- [x] File drop zone + `<input type=file>` (keyboard accessible), read file as text (RxJS `from(file.text())`)
- [x] Preview: detected format, issue count, warnings, sprint picker (typed reactive form)
- [x] "Load sample data" button using `public/samples/*`
- [x] Field mapping section (story points / sprint field candidates)
- [x] Rule settings form bound to `HealthConfigRepository` (approval mode, statuses, labels, prefix, regex)
- [x] Snapshot list with delete + "clear all data"

## M2 — Sprint overview

- [x] Health cards per check (severity, summary, metric numbers), overall badge
- [x] Issue table: key, type, status, labels, points, findings count
- [x] Filter bar: text, type, severity, check — `valueChanges` → `debounceTime(200)` → `toSignal`
- [x] Filters in query params (shareable URL, back button works)
- [x] Root-cause breakdown as a simple SVG bar chart (shared/ui)

## M3 — Ticket detail

- [x] Route `/sprints/:snapshotId/:key`, params via `input()`
- [x] Fields, labels, sprint history, parent link, sub-tasks
- [x] Findings that hit this issue, linked to their check
- [x] Prev/next issue navigation inside the filtered list

## M4 — Trends

- [x] Snapshot range picker
- [x] SVG line chart per check metric (shared/ui, no chart library)
- [x] Table fallback for every chart (a11y)

## M5 — Quality

- [x] Component tests for each screen (TestBed, zoneless)
- [x] Coverage gate on all of `src/app` (statements/functions/lines ≥ 95 %, branches ≥ 90 %)
- [x] axe pass (jsdom, page-level)
- [x] Live keyboard walkthrough: import → sprint → ticket → trends (chart arrows, Home/End); fixed focus
      on a page heading that renders after its data loads
- [ ] Lighthouse audit (not runnable in the agent's browser pane; run it in Chrome DevTools)
- [x] Parsing in a Web Worker for exports > 2 MB

## Later

See "Ideas parked for later" in [`BRAINSTORM.md`](BRAINSTORM.md). Also: `ng update` to Angular 23 once it is stable
(recipe in [ADR 0010](adr/0010-angular-22.md)).
