# 0010 — Upgrade to Angular 22

- Status: Accepted
- Date: 2026-12-17
- Supersedes: [0006](0006-angular-21.md)

## Context

ADR 0006 started on Angular 21 because Angular 22 needs Node ≥ 24.15 (`^22.22.3 || ^24.15.0 || >=26`) and the
dev machine ran 24.11. Angular 21 support ends around May 2027, so staying put is not an option. The latest
stable major is 22.3 (no Angular 23 yet). Angular 22 brings TypeScript 6.0, makes `OnPush` the default change
detection strategy and renames the old default to `ChangeDetectionStrategy.Eager`. Every component here was
already `OnPush`, so no component changes behaviour.

## Decision

Upgrade with `ng update @angular/core@22 @angular/cli@22 angular-eslint@22` and require Node ≥ 24.15. Drop the
now-redundant `changeDetection: ChangeDetectionStrategy.OnPush` from all components and turn on
`@angular-eslint/prefer-on-push-component-change-detection` with `allowExplicitOnPush: false`, so neither an
`Eager` component nor a redundant `OnPush` can come back. Keep the stricter template diagnostics: the
migration's suppression of `nullishCoalescingNotNullable` / `optionalChainNotNullable` is not needed because
the app builds without those warnings. Move to Angular 23 with the same recipe once it is stable.

## Consequences

- Supported framework for another LTS cycle; TypeScript 6.0.
- Local and CI Node must be ≥ 24.15 (`engines` says so; CI uses the latest 24.x).
- Components are shorter; the lint rule enforces the default instead of a convention in AGENTS.md.
- `resource()` / `linkedSignal` code (`settledView`) works unchanged; revisit it if a future major changes how
  `resource()` keeps its value across param changes.
