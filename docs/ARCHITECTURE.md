# Architecture

Sprint Health Dashboard is a browser-only Angular app. It reads a Jira export (JSON or CSV), keeps it in
IndexedDB and shows the patterns that come up every sprint: stories that entered the sprint unapproved, bugs by
root-cause label, test debt, carry-over and unestimated work. There is no backend and nothing leaves the browser.

## Goals and non-goals

| Goals                                                    | Non-goals                                         |
| -------------------------------------------------------- | ------------------------------------------------- |
| Import a Jira export in seconds, offline                 | Talking to the Jira API (exports only, for now)   |
| Rules are explicit, configurable and unit-tested         | Multi-user, sharing, server persistence           |
| Trends across sprints from repeated imports              | Pixel-perfect charts library — plain SVG is fine  |
| A codebase an AI agent can change safely (see below)     | Supporting every custom Jira field out of the box |
| Learning ground: standalone, signals, zoneless, Vitest … |                                                   |

## Big picture

```mermaid
flowchart LR
  file[/Jira export<br/>JSON or CSV/] --> import

  subgraph pure["Pure TypeScript — no Angular, no browser, deterministic"]
    import["import/<br/>detect · parse · normalise"]
    domain["domain/<br/>model · health checks · trends"]
    import --> domain
  end

  subgraph angular["Angular"]
    da["data-access/<br/>IndexedDB repositories · stores (signals)"]
    features["features/<br/>import · sprint · ticket · trends<br/>(lazy routes)"]
    shared["shared/ui<br/>presentational components"]
    core["core/<br/>shell · error handling"]
  end

  da --> import
  da --> domain
  features --> da
  features --> shared
  features --> domain
  shared --> domain
  da <--> idb[(IndexedDB)]
```

The important property: **everything that decides something is pure TypeScript** (`import/`, `domain/`).
Angular only moves data in and out and renders it. Pure code is trivially testable, fast to test, and the
part an AI agent can change with the least risk.

## Layers

Enforced by `scripts/check-architecture.mjs` (runs in `npm run verify`, in CI and as a Claude Code Stop hook).

| Layer           | Path                   | May import                          | Notes                                                                    |
| --------------- | ---------------------- | ----------------------------------- | ------------------------------------------------------------------------ |
| domain          | `src/app/domain`       | nothing                             | Model, health checks, sprint helpers, trends. No `new Date()`, no random |
| import          | `src/app/import`       | domain, `papaparse`                 | Jira JSON/CSV → `Issue[]`. Same purity rules as domain                   |
| data-access     | `src/app/data-access`  | domain, import                      | `idb` repositories, signal stores, `CLOCK` / `ID_GENERATOR` tokens       |
| shared          | `src/app/shared`       | domain (types)                      | Presentational: `input()` / `output()` only, no services                 |
| core            | `src/app/core`         | shared, data-access, domain         | App shell, navigation, global error handler                              |
| features/<name> | `src/app/features/<n>` | shared, core, data-access, domain   | One folder per lazy route. **Never another feature**                     |
| root            | `src/app/*.ts`         | everything, incl. features (routes) | `app.config.ts`, `app.routes.ts`, `app.ts`                               |
| testing         | `src/testing`          | —                                   | Builders and fixtures, importable from `*.spec.ts` only                  |

Features may not import `import/`, yet the import screen's field-mapping form needs the parser's types.
`data-access/index.ts` therefore re-exports `FieldCandidates`, `FieldMapping` and `FieldOption` from
`import/` (types only, no code). Features take them from `data-access`, the layer that hands them the
candidate fields anyway, so the layer rule stays as it is and `import/` stays an implementation detail.

## Domain model

```mermaid
classDiagram
  class ImportSnapshot {
    id
    importedAt
    fileName
    format: jira-json | jira-csv
    sprintName
    warnings[]
  }
  class Issue {
    key
    type: story|bug|task|subtask|epic|other
    status / statusCategory
    labels[] components[] sprints[]
    storyPoints
    parentKey
    created / resolved
  }
  class HealthConfig {
    approval (status | label mode)
    rootCause (labelPrefix, knownCauses)
    testDebt (debtLabels, testSubtaskPattern)
  }
  class HealthCheck {
    id title description
    evaluate(ctx) HealthCheckResult
  }
  class SprintHealthReport {
    overall: ok|warning|critical
    results[]
  }
  ImportSnapshot "1" *-- "many" Issue
  HealthCheck ..> HealthConfig : reads its slice
  SprintHealthReport "1" *-- "many" HealthCheckResult
```

- **Snapshot** = one imported file. Re-importing next sprint's export creates a new snapshot; trends are
  computed across snapshots, so history is just "more imports".
- **Health check** = a pure rule with a stable `id`, producing a severity, a one-line summary, per-issue
  findings and named `metrics`. Metrics are what the trends screen plots, so metric keys are a contract.
- **Health config** = the knobs (which statuses mean "unapproved", root-cause label prefix, what counts as a
  test sub-task). Stored in IndexedDB, edited on the import screen.

### Health checks (v1)

| id                    | Question it answers                                  | Default rule                                                     |
| --------------------- | ---------------------------------------------------- | ---------------------------------------------------------------- |
| `unapproved-stories`  | Did we pull stories into the sprint before approval? | status ∈ Draft / Analysis / Waiting for Approval / Open          |
| `bug-root-causes`     | Why do our bugs happen?                              | label `root-cause:{spec,task,code,env,product,unclear}`          |
| `test-debt`           | What did we ship without tests?                      | done story with `test-debt`/`no-tests` label or no test sub-task |
| `carry-over`          | What keeps sliding to the next sprint?               | issue also in an earlier sprint                                  |
| `unestimated-stories` | What did we commit to without sizing it?             | story without story points                                       |

Adding a check: `.claude/skills/new-health-check/SKILL.md`.

## Data flow

```mermaid
sequenceDiagram
  actor U as User
  participant F as features/import
  participant S as SnapshotStore (signals)
  participant P as import/parseJiraExport
  participant R as SnapshotRepository
  participant D as domain/buildHealthReport

  U->>F: drop file
  F->>S: loadPreview({ fileName, content }, mapping, { signal })
  S->>P: parseJiraExport (Web Worker above 2 MB)
  P-->>S: issues, sprintNames, warnings
  S-->>F: + suggestedSprint (domain primarySprint)
  F->>S: loadFieldCandidates({ fileName, content }, { signal }) — once per file
  U->>F: pick sprint, confirm
  F->>S: importFile(file, sprintName)
  S->>R: save(snapshot) — one IDB transaction
  S-->>F: snapshot (id from ID_GENERATOR, importedAt from CLOCK)
  F->>F: navigate /sprints/:snapshotId
  Note over F,D: sprint page: resource(snapshotId → store.loadReport) → buildHealthReport(snapshot, config)
```

## Persistence (IndexedDB)

Database `sprint-health`, accessed through [`idb`](https://github.com/jakearchibald/idb):

| Store             | Key                       | Value            | Why separate                               |
| ----------------- | ------------------------- | ---------------- | ------------------------------------------ |
| `snapshot-meta`   | `id` (+ importedAt index) | `SnapshotMeta`   | Listing snapshots never loads every issue  |
| `snapshot-issues` | `id`                      | `{ id, issues }` | Loaded only for the opened snapshot/trends |
| `settings`        | `'health-config'`         | `HealthConfig`   | Deep-merged over defaults on read          |

Schema changes go through the `upgrade` switch in `data-access/db.ts` (bump the version, add a `case`).

## Routes and screens

| Route                       | Feature  | Shows                                                                   |
| --------------------------- | -------- | ----------------------------------------------------------------------- |
| `/import`                   | `import` | File drop, format detection, preview, sprint picker, rule settings form |
| `/sprints/:snapshotId`      | `sprint` | Health cards per check, filterable issue table (RxJS-debounced filters) |
| `/sprints/:snapshotId/:key` | `ticket` | One issue: fields, findings that hit it, sub-tasks, parent              |
| `/trends`                   | `trends` | Metric lines across snapshots (SVG), per check                          |
| `/`                         | —        | Redirect: last snapshot if any, else `/import`                          |

Every feature is a lazy `loadComponent` / `loadChildren` route; route params arrive as component `input()`s
(`withComponentInputBinding()`).

The sprint, ticket and trends pages key their `resource()` on `SnapshotStore.version` as well as on the
route param. This is defensive: today every write (import, delete, rule settings, clear all) happens on
the import screen, so none lands while these pages are mounted, but a later one must not leave a stale
report on screen. `resource()` drops its value whenever its params change, so the pages render through
`settledView()` (`core/resource`): while the same snapshot reloads, the last settled state stays on
screen, which keeps the filters, the chosen range and the focused `<h1>`; only a new snapshot shows
loading again. After
"Clear all data" the import page also resets the rule settings form to the defaults (`StoredImports`
emits `cleared`), since the stored rules may already have equalled the defaults and so not change.

Errors a page expects (a failed `resource()` read, a malformed export) are shown by that page. Anything
uncaught ends in `AppErrorHandler` (`core/error`, provided as Angular's `ErrorHandler`; window errors and
unhandled rejections reach it through `provideBrowserGlobalErrorListeners()`). It logs the error with
`console.error` and sets a generic message (never the error text, which may quote Jira data) that the
shell shows in a dismissible `role="alert"` banner at the top of `<main>`.

## Angular choices

| Topic            | Choice                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------ |
| Components       | Standalone, `OnPush` (both defaults), `input()`/`output()`, native control flow            |
| Change detection | Zoneless (the default since Angular 21: no zone.js, no provider) — signals drive rendering |
| State            | Signals in stores; `computed()` for derived data; `resource()` for async IDB reads         |
| RxJS             | At the edges only: form `valueChanges` → `debounceTime` → `toSignal`; file reading         |
| Forms            | Reactive forms (typed) for import + rule settings                                          |
| Tests            | Vitest via `@angular/build:unit-test`; pure code tested without TestBed; `fake-indexeddb`  |
| Browser tests    | Same runner in headless Chromium (Playwright) for `*.browser.spec.ts`, ADR 0009            |
| Lint             | angular-eslint (+ template a11y rules), Prettier, architecture guard                       |

ADRs with the reasoning: [`docs/adr`](adr).

## Accessibility

Target: WCAG 2.2 AA. Enforced in four places:

- **Lint**: angular-eslint template a11y rules.
- **axe-core in specs**: `expectNoAxeViolations()` in `src/testing/axe.ts` runs WCAG 2.x A/AA and
  best-practice rules on every screen and shared component. `app.integration.spec.ts` runs it at page level
  (shell included: skip link, landmarks, one `<h1>`). axe runs on the whole document then, since it skips
  page-level rules for an element. The helper fills jsdom gaps axe needs (`elementsFromPoint`, a null
  canvas context) and fails when a rule errors instead of letting axe report it as merely "incomplete".
  Rules jsdom cannot evaluate are off, with the reason in `axe.ts`:
  - `color-contrast`, `color-contrast-enhanced`, `link-in-text-block`: no painted colours;
  - `target-size`, `scrollable-region-focusable`: no layout;
  - `label-content-name-mismatch`: needs a canvas (checked by hand: the stored-import "Delete" button
    is named "Delete import …");
  - `document-title`, `html-has-lang`, `html-lang-valid`: they would test jsdom's document, not
    `src/index.html` (which has `lang="en"` and a `<title>`; route titles set the rest).
- **Contrast in a real browser**: `app.contrast.browser.spec.ts` (`npm run test:browser`, ADR 0009) runs
  axe `color-contrast` and `link-in-text-block` on every screen in Chromium, with the tokens, fonts and layout
  as shipped. `src/testing/contrast.ts` waits for the fonts, finishes running animations, and fails on
  violations and on "incomplete" results alike. Two things axe cannot measure are handled there:
  - the shell backdrop (gradient glow and contour lines): replaced during the check by its lightest area,
    the glow's peak (`--accent` 6 % over `--bg`), the worst case for light text. The 1.2 px contour lines
    are left out; on top of the peak they would take the critical badge to about 4.1 on those pixels;
  - SVG chart text (axe treats `<svg>` as an image): measured by `svgTextContrast()`, the fill (with
    opacity) against the composited background under the chart.
- **Token table**, the expected values (WCAG formula) behind that check. Badges are the tone at 12 % over
  their background:

| Token            | On `--bg` / `--surface` / glow peak | As badge on `--surface` / glow peak | Needs            |
| ---------------- | ----------------------------------- | ----------------------------------- | ---------------- |
| `--text`         | 17.1 / 15.8 / 15.3                  | —                                   | 4.5              |
| `--text-muted`   | 8.1 / 7.5 / 7.3                     | 6.2 / 5.9 (muted badge)             | 4.5              |
| `--accent`       | 17.0 / 15.8 / 15.2                  | —                                   | 4.5 (`--link`)   |
| `--focus`        | 17.0 / 15.8 / 15.2                  | —                                   | 3 (focus ring)   |
| `--sev-ok`       | 11.1 / 10.3 / 9.9                   | 8.2 / 7.8                           | 4.5 (badge text) |
| `--sev-warning`  | 10.7 / 10.0 / 9.6                   | 7.9 / 7.6                           | 4.5 (badge text) |
| `--sev-critical` | 6.4 / 5.9 / 5.7                     | 5.1 / 4.9                           | 4.5 (badge text) |

`--border` (about 1.4–1.5) is used only on decorative containers (cards, fieldsets, drop zone, chart
grid). Form controls keep the browser's own borders, so WCAG 1.4.11 does not apply to it. Busy buttons
(`aria-disabled`, `opacity: 0.6`) count as inactive controls, which have no contrast requirement.

Keyboard: the skip link is the first tab stop and moves to `<main tabindex="-1">`. Focus moves to the
page `<h1>` after in-app navigation, without scrolling: the router scrolls a new page to the top and
restores the old position on back/forward (`withInMemoryScrolling`). A page that renders after its
data loads gets that position again from the shell once its `<h1>` appears; query-param-only
navigations (filters) do not scroll. `:focus-visible` gives a 2px `--focus` outline everywhere. Only
`main` (focused by script) and the chart points, which use a filled, larger dot on `:focus-visible`
instead, turn the outline off. Chart points are one tab stop (roving tabindex, arrows / Home / End).
The current nav link has `aria-current="page"`. Errors use `role="alert"`. Loading text goes into a
`role="status"` region that is always rendered (empty when idle, no margin via `:empty`), so screen
readers announce the text change rather than miss a region inserted along with its text.

## AI-driven development

The repo is set up so an agent (Claude Code, or anything reading `AGENTS.md`) gets fast, automatic feedback:

```mermaid
flowchart LR
  A[Agent edits a file] -->|PostToolUse hook| P[Prettier on that file]
  A --> T[Writes / runs Vitest specs]
  A -->|Stop hook| G{architecture guard}
  G -- violation --> A
  G -- ok --> V[npm run verify<br/>arch · format · types · lint · tests · build]
  V --> CI[GitHub Actions: same verify]
```

- `AGENTS.md` — the one source of truth for conventions; `CLAUDE.md` imports it.
- `.claude/rules/*.md` — path-scoped rules (domain purity, Angular components, tests).
- `.claude/agents/` — reviewer, test writer, architect (read-only) subagents.
- `.claude/skills/` — repeatable recipes: new health check, new feature route, ADR.
- `.mcp.json` — Angular CLI MCP server (docs search, best practices, examples).
- `docs/ROADMAP.md` — the work queue, written as small vertical slices an agent can take one at a time.
