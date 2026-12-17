# Sprint Health Dashboard

Sprint reviews and retros keep finding the same few patterns: stories that entered the sprint before they
were approved, bugs nobody classified, stories closed without tests, tickets sliding from sprint to sprint.
Each time somebody digs them out of Jira by hand. A Jira export already contains all of it.

**Sprint Health Dashboard turns one Jira export into a one-screen health report, and a series of exports into
a trend.** It is a browser-only Angular 22 app: the export is parsed in a Web Worker, kept in IndexedDB, and
never leaves your machine. There is no backend.

![Sprint health report](docs/screenshots/sprint.png)

| Trends across imports                  | One ticket and why it is flagged       |
| -------------------------------------- | -------------------------------------- |
| ![Trends](docs/screenshots/trends.png) | ![Ticket](docs/screenshots/ticket.png) |

## Health checks

| Check               | Question it answers                                  | Default rule                                                       |
| ------------------- | ---------------------------------------------------- | ------------------------------------------------------------------ |
| Unapproved stories  | Did we pull stories into the sprint before approval? | status is Draft / Analysis / Waiting for Approval / Open           |
| Bug root causes     | Why do our bugs happen?                              | label `root-cause:{spec,task,code,env,product,unclear}`            |
| Test debt           | What did we ship without tests?                      | done story with a `test-debt`/`no-tests` label or no test sub-task |
| Carry-over          | What keeps sliding to the next sprint?               | issue also in an earlier sprint                                    |
| Unestimated stories | What did we commit to without sizing it?             | story without story points                                         |

Every rule is configurable on the import screen (statuses, label prefix, field mapping). Each check produces a
severity, per-issue findings and named metrics, which the trends screen plots across imports.

## Quick start

Needs Node ≥ 24.15 (Angular 22, see [ADR 0010](docs/adr/0010-angular-22.md)).

```bash
npm install
npm start          # http://localhost:4200, then "Load sample data" on the import screen
npm run verify     # architecture guard → format → types → lint → tests + coverage gate → build
```

Browser tests (contrast, the Web Worker, real IndexedDB) run in headless Chromium, which Playwright downloads
(~100 MB) only when you ask for it ([ADR 0009](docs/adr/0009-browser-tests.md)):

```bash
npm run test:browser:install   # once: Chromium headless shell from Playwright's CDN
npm run test:browser
npm run screenshots            # regenerates docs/screenshots against a running dev server
```

## Screens

| Route                       | What                                             |
| --------------------------- | ------------------------------------------------ |
| `/import`                   | Drop a Jira JSON/CSV export, see warnings, save  |
| `/sprints/:snapshotId`      | Health report for one import: checks, findings   |
| `/sprints/:snapshotId/:key` | One ticket: fields, which checks flag it and why |
| `/trends`                   | Metrics per check across imports                 |

## How it is built

- **Angular 22, the 2026 way**: standalone and OnPush by default, zoneless, signals and `computed()` for
  state, `resource()` for async IndexedDB reads, `input()`/`output()`, native control flow, lazy routes with
  params as component inputs. RxJS only at the edges.
- **Pure core**: `domain/` (health checks, sprint logic, trends) and `import/` (Jira JSON/CSV parsing) are
  plain TypeScript with no Angular, no browser globals and no hidden time or randomness. A dependency guard
  (`scripts/check-architecture.mjs`) enforces the layer rules in `verify`, in CI and on every agent turn.
- **Data**: IndexedDB through `idb`, behind repositories and signal stores. Big exports are parsed in a Web
  Worker so the UI stays responsive.
- **No chart or UI library**: the charts are plain SVG with keyboard support (arrows, Home/End) and a text
  alternative; the design uses self-hosted fonts and CSS custom properties.
- **Quality gates**: Vitest through `ng test` with a coverage gate on all of `src/app` (≥ 95 % statements,
  lines, functions; ≥ 90 % branches), axe checks on every page, typed angular-eslint including template
  accessibility rules, and real-browser tests for WCAG AA contrast.
- **Privacy**: no network call carries user data, no analytics. Fixtures are synthetic (project key `SHD`).

Details: [Architecture](docs/ARCHITECTURE.md) and the [decision records](docs/adr/README.md).

## Built with AI agents

The repo is set up so a coding agent gets the same rules and the same fast feedback a human would
([ADR 0005](docs/adr/0005-ai-driven-workflow.md)):

- [`AGENTS.md`](AGENTS.md): the short, tool-neutral rulebook (layers, conventions, definition of done).
- `.claude/rules/`: path-scoped rules that load only when an agent touches that layer.
- `.claude/skills/`: repeatable workflows, such as adding a health check end to end, adding a screen, writing
  an ADR, or taking the next roadmap slice.
- `.claude/agents/`: read-only reviewers (Angular conventions, architecture impact) and a test writer.
- Hooks: Prettier runs after every edit, and the architecture guard runs before an agent may finish.

Rules that matter are enforced mechanically (guard, lint, coverage gate, CI), not only written down. See the
[AI-driven development](docs/ARCHITECTURE.md#ai-driven-development) section for the feedback loop.

## Getting a Jira export

- **CSV**: Jira issue search → Export → CSV (all fields).
- **JSON**: `GET /rest/api/3/search/jql?jql=sprint=…&fields=*all` saved to a file.

Field names differ between Jira instances (story points, sprint); the parser uses a field mapping with
sensible defaults and reports what it could not map as import warnings.

## Docs

- [Architecture](docs/ARCHITECTURE.md): layers, data flow, IndexedDB schema, routes
- [Decisions (ADR)](docs/adr/README.md)
- [Roadmap](docs/ROADMAP.md): next slices
- [Brainstorm](docs/BRAINSTORM.md): problem, signals, risks, parked ideas

## License

[MIT](LICENSE)
