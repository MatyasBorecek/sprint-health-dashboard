# 0006 — Angular 21 instead of 22 for now

- Status: Superseded by 0009
- Date: 2026-12-17

## Context

Angular 22 (latest at project start) requires Node ≥ 24.15; the dev machine runs Node 24.11. Angular 21 is
LTS and already has everything the project is for: zoneless by default, Vitest runner, signals, `resource()`.

## Decision

Start on Angular 21. Upgrade with `ng update @angular/core@22 @angular/cli@22` once Node is upgraded.

## Consequences

- No Node upgrade needed to start.
- One planned migration (tracked in `ROADMAP.md` → Later).
