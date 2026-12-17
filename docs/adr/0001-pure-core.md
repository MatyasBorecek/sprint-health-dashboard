# 0001 — Pure TypeScript core, Angular at the edges

- Status: Accepted
- Date: 2026-12-17

## Context

The value of the app is in the rules (what counts as unapproved, test debt, a root cause) and in parsing
messy Jira exports. Both change often and must be trustworthy. Angular code is slower to test and harder for
an agent to change without side effects.

## Decision

`src/app/domain` and `src/app/import` are framework-free, deterministic TypeScript: no Angular, no browser
globals, no `new Date()`/`Date.now()`/`Math.random()` — time and ids are parameters. Angular code
(`data-access`, `features`, `shared`, `core`) only loads, stores and renders. `scripts/check-architecture.mjs`
enforces it.

## Consequences

- Rules and parsers are unit-tested without TestBed, in milliseconds.
- Parsing can move to a Web Worker unchanged.
- One more indirection: stores call pure functions instead of doing the work inline.
