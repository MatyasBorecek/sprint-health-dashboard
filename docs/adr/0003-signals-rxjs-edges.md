# 0003 — Signals for state, RxJS only at the edges

- Status: Accepted
- Date: 2026-12-17

## Context

Angular's reactivity is signal-first; zoneless rendering depends on it. RxJS is still the best tool for
time-based streams (debounce, cancellation).

## Decision

State lives in signals (`signal`, `computed`, `resource`). RxJS is used where time matters — form
`valueChanges` with `debounceTime`/`distinctUntilChanged`, file reading — and is converted with `toSignal`
at the boundary. No `BehaviorSubject` stores, no manual `subscribe` in components.

## Consequences

- Templates read signals only; no `async` pipe juggling.
- One idiom for derived data (`computed`), easy for agents to follow.
