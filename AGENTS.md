# AGENTS.md

Guide for AI coding agents (and humans) working in this repo. Keep it short: details live in `docs/`.

## What this is

Browser-only Angular 22 app: import a Jira export (JSON/CSV) → IndexedDB → sprint health checks (unapproved
stories, bug root causes, test debt, carry-over, unestimated work) and trends across imports. No backend.
Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Why: [`docs/adr`](docs/adr). Next work:
[`docs/ROADMAP.md`](docs/ROADMAP.md).

## Commands

| Task                   | Command                                                                           |
| ---------------------- | --------------------------------------------------------------------------------- |
| Dev server             | `npm start` → http://localhost:4200                                               |
| All tests once         | `npm run test:ci`                                                                 |
| Tests for one area     | `npx ng test --watch=false --include "src/app/domain/**/*.spec.ts"`               |
| Lint                   | `npm run lint`                                                                    |
| Layer rules            | `npm run check:arch`                                                              |
| Types (app + specs)    | `npm run typecheck`                                                               |
| Browser tests          | `npm run test:browser` (once before: `npm run test:browser:install`)              |
| **Definition of done** | `npm run verify` (arch → format → types → lint → tests + coverage → build), green |

## Map

```
src/app/
  domain/        pure TS: model/, health/ (checks + registry + report), sprint/, trends/
  import/        pure TS: Jira JSON/CSV → Issue[] (papaparse)
  data-access/   IndexedDB (idb) repositories, signal stores, CLOCK / ID_GENERATOR tokens
  shared/ui/     presentational components (input/output only)
  core/          app shell, error handling, `/` redirect, resource helpers
  features/      import/ sprint/ ticket/ trends/ — one lazy route each
src/testing/     anIssue() builder, Jira fixtures — for *.spec.ts only
public/samples/  sample Jira exports for "load sample data"
scripts/         check-architecture.mjs, Claude Code hooks
```

## Hard rules (the guard and CI enforce them)

1. **Layers**: domain → nothing; import → domain; data-access → domain, import; shared → domain;
   features → shared, core, data-access, domain — never another feature. See ARCHITECTURE.md#layers.
2. **Pure core**: `domain/` and `import/` have no Angular, no browser globals, no `new Date()`, `Date.now()`,
   `Math.random()`. Pass time and ids in. Services get them from `CLOCK` / `ID_GENERATOR`.
3. **Contracts**: `domain/model` types and health-check metric keys are contracts (trends and stored data
   depend on them). Changing one = update all users + say so in the commit message.
4. **Tests with code**: every new function in domain/import gets a spec in the same change; bug fix = failing
   spec first.

## Angular conventions

- Standalone only; never write `standalone: true` or `changeDetection` (OnPush is the default; lint rejects
  `Eager` and a redundant `OnPush`).
- Zoneless: state in signals; derived state via `computed()`; async reads via `resource()`.
- `input()`, `output()`, `model()`, `viewChild()` — no decorators. Host bindings in `host: {}`.
- `inject()` — no constructor injection. Services `providedIn: 'root'` unless scoped to a route.
- Templates: `@if` / `@for` (with `track`) / `@switch`; `[class.x]` / `[style.x]`, not ngClass/ngStyle;
  no logic beyond a property read or a simple call of a signal.
- Typed reactive forms. RxJS only at the edges (`valueChanges` + `debounceTime` → `toSignal`); no manual
  `subscribe` in components (use `takeUntilDestroyed` if unavoidable).
- Routes: lazy `loadComponent`, params as component inputs (`withComponentInputBinding()`).
- Accessibility: must pass the angular-eslint template a11y rules and WCAG AA (labels, focus, contrast).
- Files: 2025 style guide names (`sprint-overview.ts`, not `.component.ts`); selector prefix `app-`.

## Testing

- Vitest through `ng test`. Pure code: plain `describe/it/expect`, no TestBed.
- Build issues with `anIssue({...})` from `src/testing/issue.builder.ts`; override only what the test is about.
- IndexedDB specs: `import 'fake-indexeddb/auto'`, unique DB per test via `APP_DB` override, close + delete after.
- Name tests by behaviour: `it('flags a done story without a test sub-task')`.
- Only what jsdom cannot check goes into `*.browser.spec.ts` (real Chromium, ADR 0009): contrast, the worker,
  real IndexedDB. Not part of `verify`; run it when you touch tokens, styles, the worker or the stores.

## Workflow for a change

1. Read the relevant ADR / ARCHITECTURE section; pick the slice from ROADMAP.md.
2. Pure logic first, test first. Then data-access, then UI.
3. `npm run verify`. Fix, don't skip. Don't disable lint rules or weaken the guard to get green.
4. Small commits, imperative English subject (`Add carry-over check`), body says why.

## Don't

- Add a backend, analytics, or any network call with user data — exports are sensitive.
- Add a UI or chart library without an ADR.
- Put real Jira data in fixtures — synthetic only (project key `SHD`).
