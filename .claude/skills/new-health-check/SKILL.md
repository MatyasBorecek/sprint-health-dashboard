---
name: new-health-check
description: Add a new sprint health rule end to end — pure check with thresholds, registry entry, specs, docs. Use when asked to add, detect, flag or measure a new sprint pattern (e.g. "flag bugs without component", "add a scope-creep check").
---

# New health check

A check is a pure function from issues + config to a result. Trends plot its `metrics`, so metric keys are a
stored contract.

1. **Define** — write down: id (kebab-case), the question it answers, which `Issue` fields it reads, metric
   keys, and the ok/warning/critical rule. If it needs a config knob, it goes into `HealthConfig` in
   `src/app/domain/model/health-config.ts` with a default in `DEFAULT_HEALTH_CONFIG` (the repository
   deep-merges, so old stored configs keep working). If it needs a field `Issue` lacks, add it to the model
   and to both parsers in `src/app/import/` first.
2. **Test first** — `src/app/domain/health/checks/<id>.spec.ts` using `anIssue()` and the `ctxOf` helper
   from `check-test-helpers.ts`. Cover: empty sprint, exactly-at-threshold, one over, sub-tasks, config
   variants.
3. **Implement** — `src/app/domain/health/checks/<id>.ts`, copying the shape of an existing check
   (e.g. `unestimated-stories.ts`): thresholds as named constants on top, `severityByCount` from
   `../severity`, one finding per offending issue, a one-sentence `summary`.
4. **Register** — add to `HEALTH_CHECKS` in `src/app/domain/health/health-checks.ts` (order = display order)
   and export from `checks` barrel if there is one.
5. **Fixtures** — if no sample issue exercises it, extend `src/testing/fixtures` and `public/samples`
   (keep JSON and CSV in sync).
6. **Docs** — add a row to the "Health checks" table in `docs/ARCHITECTURE.md`.
7. **Verify** — `npx ng test --watch=false --include "src/app/domain/**/*.spec.ts"`, then `npm run verify`.
