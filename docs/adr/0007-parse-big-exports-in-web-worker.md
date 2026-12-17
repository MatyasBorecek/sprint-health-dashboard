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
request, always terminated afterwards. The worker comes from the `PARSER_WORKER` token, which is `null`
where `Worker` does not exist. Fall back to the main thread only when no worker can be used at all (no
`Worker`, the worker cannot be created, the request cannot be posted). A worker that starts and then fails
(`error`, `messageerror`) or runs past `PARSER_TIMEOUT_MS` (60 s) is terminated and the parse rejects with a
readable `Error`, without a main-thread retry: such a file would most likely freeze or crash the page too.
Callers can pass an `AbortSignal`; aborting terminates the worker and rejects with an `AbortError`. An
`ImportError` from the worker is rebuilt as an `ImportError` with the same message; other error types become
a plain `Error` with the same message. `SnapshotStore` parses through `JiraParser`.

## Consequences

- The UI stays responsive on big imports; small files keep the cheaper main-thread path.
- `import/` is unchanged and pure; no new layer rule, the worker is a `data-access` file.
- One more tsconfig (`tsconfig.worker.json`) and a `webWorkerTsConfig` build option.
- Preview and field candidates are read asynchronously (`loadPreview`, `loadFieldCandidates`); the import
  screen loads them with `resource()` and keeps the last preview on screen while a new mapping is parsed.
- Spawning a worker per request costs a few milliseconds, negligible next to a > 2 MB parse.
- A big file that crashes the worker (usually out of memory) fails with a message instead of being retried
  on the main thread; the user has to import a smaller export.
- The import screen cancels a stale preview (new file or mapping picked) by aborting it.
