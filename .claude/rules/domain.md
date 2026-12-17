---
paths:
  - 'src/app/domain/**'
  - 'src/app/import/**'
---

# Pure core rules (domain/, import/)

- Plain TypeScript. Imports: `domain/` nothing outside itself; `import/` only `domain/` and `papaparse`.
- Deterministic: no `new Date()`, `Date.now()`, `Math.random()`, `crypto`, `window`, `document`,
  `localStorage`, `indexedDB`. Take `now: Date` or ids as parameters.
- Functions over classes; inputs `readonly`; return new objects, never mutate arguments.
- No `any`. Parse untrusted input as `unknown` and narrow with small type guards.
- Bad input is data, not an exception: collect `warnings` and skip the row. Throw (`ImportError`) only when the
  whole file is unusable.
- Health checks: one file per check in `domain/health/checks/`, thresholds as named constants at the top,
  register in `health-checks.ts`. Metric keys are a stored contract — never rename, only add.
- Every exported function has a spec next to it. Use `anIssue()`.
