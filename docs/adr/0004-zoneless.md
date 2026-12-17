# 0004 — Zoneless change detection

- Status: Accepted
- Date: 2026-12-17

## Context

Angular 21 creates zoneless apps by default. Zone.js costs bundle size and hides where change detection
comes from.

## Decision

Run without zone.js. All components are `OnPush` and render from signals.

## Consequences

- Smaller bundle, explicit reactivity.
- Code that mutates plain fields after async work will not re-render — use signals.
- Component tests rely on `fixture.whenStable()` / signals, not `fakeAsync` zone tricks.
