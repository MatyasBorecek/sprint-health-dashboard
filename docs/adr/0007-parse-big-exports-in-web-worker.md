# 0007 — Parse big exports in a Web Worker

- Status: Accepted
- Date: 2026-12-17

## Context

`parseJiraExport` is pure and synchronous. A multi-megabyte Jira export blocks the main thread while it
parses, which freezes the import screen. The parser and the field-candidate scan live in `import/`, which must
stay free of browser globals (ADR 0001). Tests run in jsdom, which has no `Worker`.

## Decision

Parse files over 2 MB (`WORKER_THRESHOLD_CHARS`, counted in characters: Jira exports are almost all ASCII)
in a Web Worker owned by `data-access`: `jira-parser.worker.ts` runs the pure `import/` functions through a
small message protocol, and the `JiraParser` service picks the worker or the main thread. A fresh worker per
request, terminated afterwards. The worker comes from the `PARSER_WORKER` token, which is `null` where
`Worker` does not exist; then, and when the worker itself fails (cannot start, crashes, cannot send its
answer), the file is parsed on the main thread. An `ImportError` from the worker is rebuilt as an
`ImportError` with the same message. `SnapshotStore` parses through `JiraParser`.

## Consequences

- The UI stays responsive on big imports; small files keep the cheaper main-thread path.
- `import/` is unchanged and pure; no new layer rule, the worker is a `data-access` file.
- One more tsconfig (`tsconfig.worker.json`) and a `webWorkerTsConfig` build option.
- Preview and field candidates must be read asynchronously (`loadPreview`, `loadFieldCandidates`) to benefit;
  the sync `preview` / `fieldCandidates` stay for callers not yet migrated.
- Spawning a worker per request costs a few milliseconds, negligible next to a > 2 MB parse.
