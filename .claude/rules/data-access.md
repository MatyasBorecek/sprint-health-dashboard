---
paths:
  - 'src/app/data-access/**'
---

# Data-access rules

- IndexedDB only through `APP_DB` (`db.ts`). Schema change = bump `DB_VERSION` and add a `case` to the
  `upgrade` switch (no `break`, so old DBs run every step). Never edit an existing case.
- A write that touches more than one store runs in one transaction.
- `SnapshotMeta` list reads must never load issues.
- Time and ids come from `CLOCK` and `ID_GENERATOR`, so tests are deterministic.
- Stores: private writable signals, public readonly signals / `computed`; async loads via `resource()`.
  Business rules are called from `domain/`, not re-implemented here.
- Specs: `import 'fake-indexeddb/auto'`, unique DB name per test via `APP_DB` override, `close()` then
  `deleteDB` in `afterEach`.
