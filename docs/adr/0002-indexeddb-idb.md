# 0002 — IndexedDB through `idb`, meta/issues split

- Status: Accepted
- Date: 2026-12-17

## Context

No backend. Exports can hold thousands of issues; we keep many snapshots for trends. `localStorage` is
synchronous and capped around 5 MB. Raw IndexedDB is verbose and callback-based.

## Decision

Use IndexedDB via `idb` (~1 kB, promise-based, typed `DBSchema`). Store snapshot metadata and issues in
separate object stores so listing never loads issues. Schema versions go through a `switch (oldVersion)`
upgrade without `break`. Tests use `fake-indexeddb`.

## Consequences

- Fast list views; full load only for the opened snapshot or trends.
- A snapshot write touches two stores → always one transaction.
- Data is per browser profile; "export/import backup" may be needed later.
