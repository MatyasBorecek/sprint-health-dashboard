---
paths:
  - 'src/app/features/**'
  - 'src/app/shared/**'
  - 'src/app/core/**'
  - 'src/app/*.ts'
  - 'src/**/*.html'
  - 'src/**/*.scss'
---

# Angular rules (features/, shared/, core/)

## Components

- Standalone and OnPush are the defaults: never write `standalone: true` or `changeDetection` (lint enforces it).
- `input()` / `input.required()`, `output()`, `model()`, `viewChild()`; host bindings in `host: {}`.
- `inject()` only. Inline template for < ~30 lines, else `name.html` next to `name.ts`.
- Smart components live in `features/<name>/` and talk to stores; `shared/ui` components are dumb:
  inputs in, outputs out, no injected services.
- A feature never imports another feature. Shared bits go to `shared/ui` (UI) or `domain` (logic).

## State and RxJS

- Read state from store signals; derive with `computed()`. Never copy a signal into a plain field.
- `effect()` only for syncing to the outside world (e.g. writing query params), never to derive state.
- Forms: typed reactive forms (`FormBuilder.nonNullable`). Filters: `valueChanges.pipe(debounceTime(200),
distinctUntilChanged())` → `toSignal`. No manual `subscribe`; if unavoidable, `takeUntilDestroyed()`.

## Templates

- `@if`, `@for (x of xs; track x.key)`, `@switch`, `@let` for repeated reads.
- `[class.is-critical]="..."`, `[style.width.%]="..."` — no `ngClass` / `ngStyle`.
- No logic beyond reading signals and calling simple methods. Format numbers with pipes.
- Accessibility: every control has a `<label>`; tables have `<th scope>`; icon buttons have `aria-label`;
  colour is never the only signal (severity also as text). Focus moves to the page `<h1>` after navigation.

## Routing

- Each feature exports `routes` or a component loaded with `loadComponent` from `app.routes.ts`.
- Route params arrive as `input()` (router uses `withComponentInputBinding()`).
- Titles via the route `title` property.

## Styles

- Component SCSS stays under the 4 kB budget; tokens (colours, spacing) as CSS custom properties in
  `src/styles.scss`. Severity colours: `--sev-ok`, `--sev-warning`, `--sev-critical`.
