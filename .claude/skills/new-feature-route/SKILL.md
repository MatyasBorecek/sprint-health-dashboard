---
name: new-feature-route
description: Add a new lazy-loaded screen (feature) to the app — folder, component, route, title, specs. Use when asked for a new page, screen, view or route.
---

# New feature route

1. **Folder** — `src/app/features/<name>/`. Entry component `<name>-page.ts` (+ `.html`/`.scss` if large).
   Generate with `npx ng generate component features/<name>/<name>-page`
   then trim the boilerplate.
2. **Component** — no `changeDetection` (OnPush is the default), `inject()` the store(s) from `data-access`, route params as `input()` /
   `input.required()` (the router binds them). Derived view state with `computed()`. Dumb pieces go to
   `src/app/shared/ui/` (inputs/outputs only), never imported from another feature.
3. **Route** — in `src/app/app.routes.ts`:
   `{ path: '...', title: '... · Sprint Health', loadComponent: () => import('./features/<name>/<name>-page').then(m => m.<Name>Page) }`.
   Add a nav link in `src/app/core/layout/shell.html` if it is top-level.
4. **A11y** — one `<h1>` per page, labelled controls, `<th scope>` in tables, severity as text not only colour.
5. **Spec** — `<name>-page.spec.ts`: TestBed with the store faked via `{ provide: X, useValue: ... }`,
   renders the key state, `await fixture.whenStable()`.
6. **Verify** — `npm run check:arch` (a feature must not import another feature), then `npm run verify`.
