# Brainstorm

Raw thinking behind the project: what problem it solves, which signals matter, what could go wrong, and
which Angular concept each part teaches. Decisions that came out of it live in [`adr/`](adr), the work queue
in [`ROADMAP.md`](ROADMAP.md).

## The problem

Sprint reviews and retros keep finding the same few patterns, and each time somebody digs them out of Jira by
hand:

- stories that entered the sprint before the analysis/approval was finished → rework, "spec" bugs;
- bugs nobody classified, so the retro argues from gut feeling instead of from `root-cause:*` counts;
- stories closed without tests → test debt that shows up two sprints later;
- the same tickets sliding from sprint to sprint.

A Jira export already contains all of it. The dashboard turns one export into a one-screen answer, and a
series of exports into a trend.

## Signals worth showing

| Signal                                | Data needed                       | v1  | Notes                                                       |
| ------------------------------------- | --------------------------------- | --- | ----------------------------------------------------------- |
| Unapproved stories in sprint          | type, status, labels              | ✅  | Status-mode or label-mode, configurable                     |
| Bugs by root-cause label              | type, labels                      | ✅  | `root-cause:spec/task/code/env/product/unclear`             |
| Bugs without root cause               | type, labels, status              | ✅  | The actionable list for the retro                           |
| Test debt                             | type, status, labels, sub-tasks   | ✅  | Label or "no test sub-task"                                 |
| Carry-over                            | sprint history per issue          | ✅  | Jira keeps all sprints in the Sprint field                  |
| Unestimated stories                   | story points                      | ✅  | Custom field id differs per Jira → field mapping            |
| Scope change during sprint            | changelog                         | ⏳  | Not in a plain export; needs changelog JSON (expand)        |
| Cycle time / lead time                | created, resolved, status history | ⏳  | created→resolved is a weak proxy without changelog          |
| Bug escape rate (found after release) | fix version, environment field    | ⏳  | Needs a convention for "found on PROD"                      |
| Story ↔ bug link ("spec" bugs)        | issue links                       | ⏳  | Links are in JSON (`issuelinks`), not in CSV                |
| Workload per assignee                 | assignee, points                  | 🤔  | Easy to misuse as a performance metric — deliberately later |

## Input formats

- **JSON** — Jira REST `search` response (or saved from the browser / `jira` CLI). Rich: nested objects,
  sprint objects, links, sub-tasks. Preferred.
- **CSV** — "Export → CSV (all fields)". Repeated column names (`Labels`, `Labels`, `Sprint` …), localised
  date formats, no links. Supported because it is what most people can click in Jira.
- Field ids vary per Jira instance (`customfield_10016` story points, `customfield_10020` sprint) →
  a small field mapping with sensible defaults, editable in the UI.

## Risks and how the design answers them

| Risk                                          | Answer                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| Every Jira is configured differently          | Normalise once in `import/`; rules read only `Issue`; config + mapping |
| Rules drift from what the team actually means | Rules are pure, small, unit-tested; thresholds are named constants     |
| Exports contain sensitive data                | Nothing leaves the browser; no analytics; "clear all data" button      |
| IndexedDB schema changes break stored data    | Versioned `upgrade` switch; config deep-merged over defaults           |
| Large exports (5k+ issues) freeze the UI      | Meta/issues split; parsing is pure → can move to a Web Worker later    |
| AI agent makes a structurally wrong change    | Layer guard as Stop hook + CI; path-scoped rules; reviewer subagent    |

## Learning map — which Angular concept lives where

| Concept                       | Where it is practised                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| Standalone components         | Everywhere; no NgModules                                                                        |
| Signals, `computed`, `effect` | `data-access` stores; health report as `computed`                                               |
| `resource()` / async signals  | Loading snapshots from IndexedDB                                                                |
| Zoneless                      | Whole app; shows why signals/`async` pipe matter                                                |
| Router, lazy routes           | `features/*` via `loadComponent`; `withComponentInputBinding()`                                 |
| Typed reactive forms          | Import screen (file + sprint + field mapping), rule settings                                    |
| RxJS                          | Filter bar: `valueChanges` → `debounceTime` → `distinctUntilChanged` → `toSignal`; file reading |
| Vitest                        | Pure specs (no TestBed) for import/domain; TestBed for stores & components                      |
| Accessibility                 | angular-eslint template a11y rules; tables, focus management                                    |

## Ideas parked for later

- Read the export straight from the clipboard (paste JSON).
- Web Worker for parsing big files.
- Export the report as Markdown for the retro page / Confluence.
- PWA (installable, offline) — natural fit for a no-backend app.
- Signal Forms once they leave experimental.
- Compare two snapshots side by side ("what changed since last import").
- Rule packs: share a `HealthConfig` JSON between teams.
