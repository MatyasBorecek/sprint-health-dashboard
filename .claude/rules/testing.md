---
paths:
  - '**/*.spec.ts'
  - 'src/testing/**'
---

# Testing rules

- Vitest (`describe`, `it`, `expect`, `vi`) via `ng test`. Run one area:
  `npx ng test --watch=false --include "<glob>"`.
- Pure code (domain/, import/): no TestBed. Angular code: TestBed, zoneless; await `fixture.whenStable()`.
- Build data with `anIssue({...})`; override only fields the test is about. Fixtures in `src/testing/fixtures`
  are synthetic (project `SHD`) — never paste real Jira data.
- One behaviour per `it`, named as a sentence about behaviour. Assert on results, not on implementation calls.
- Cover boundaries: empty input, threshold edges (n-1, n, n+1), malformed rows, case-insensitivity.
- Don't delete or loosen a failing assertion to get green; fix the code or explain why the spec was wrong.
- Browser-only behaviour (real layout and contrast, the Worker, real IndexedDB) goes in `*.browser.spec.ts`, run
  with `npm run test:browser` (ADR 0009). It is not part of `verify` and not counted in coverage.
