# Sprint Health Dashboard

Browser-only Angular 22 app. Import a Jira export (JSON or CSV), keep it in IndexedDB, and see what is wrong
with the sprint: unapproved stories, bugs by root-cause label, test debt, carry-over, unestimated work — and
how it trends across imports. No backend; your export never leaves the browser.

## Quick start

```bash
npm install
npm start          # http://localhost:4200 — "Load sample data" on the import screen
npm run verify     # architecture guard → lint → tests → build
```

Browser tests (contrast, Web Worker, real IndexedDB) run in headless Chromium, which Playwright downloads
(~100 MB) only when you ask for it ([ADR 0009](docs/adr/0009-browser-tests.md)):

```bash
npm run test:browser:install   # once: Chromium headless shell from Playwright's CDN
npm run test:browser
```

Node ≥ 24.15 (Angular 22, see [ADR 0010](docs/adr/0010-angular-22.md)).

## Screens

| Route                       | What                                             |
| --------------------------- | ------------------------------------------------ |
| `/import`                   | Drop a Jira JSON/CSV export, see warnings, save  |
| `/sprints/:snapshotId`      | Health report for one import: checks, findings   |
| `/sprints/:snapshotId/:key` | One ticket: fields, which checks flag it and why |
| `/trends`                   | Metrics per check across imports                 |

## Docs

- [Architecture](docs/ARCHITECTURE.md) — layers, data flow, IndexedDB schema, routes
- [Decisions (ADR)](docs/adr/README.md)
- [Roadmap](docs/ROADMAP.md) — next slices
- [Brainstorm](docs/BRAINSTORM.md) — problem, signals, risks, parked ideas
- [AGENTS.md](AGENTS.md) — rules for AI agents and humans; `CLAUDE.md` adds Claude Code hooks, skills, subagents

## Getting a Jira export

- **CSV**: Jira issue search → Export → CSV (all fields).
- **JSON**: `GET /rest/api/3/search?jql=sprint=…&fields=*all` saved to a file.

Field names differ between Jira instances (story points, sprint); the parser uses a field mapping with
sensible defaults and reports what it could not map as import warnings.
