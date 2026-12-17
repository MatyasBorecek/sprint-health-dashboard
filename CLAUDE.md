@AGENTS.md

# Claude Code specifics

## Automatic feedback (hooks in `.claude/settings.json`)

- **PostToolUse** `Edit|Write|MultiEdit` → `scripts/hooks/format-file.mjs` runs Prettier on the touched file.
  Don't hand-format; re-read a file before an edit if the hook changed it.
- **Stop** → `scripts/hooks/stop-guard.mjs` runs the architecture guard. If it blocks you, fix the reported
  imports — never edit the guard or the hook to get past it.

## Path-scoped rules (`.claude/rules/`)

Loaded when you work on matching files: `domain.md` (pure core), `angular.md` (components, templates, forms),
`data-access.md` (IndexedDB, stores), `testing.md` (specs).

## Skills (`.claude/skills/`)

| Skill               | Use for                                                      |
| ------------------- | ------------------------------------------------------------ |
| `new-health-check`  | Adding a sprint health rule end to end                       |
| `new-feature-route` | Adding a lazy-loaded screen                                  |
| `adr`               | Recording an architecture decision                           |
| `roadmap-slice`     | "Take the next slice": pick, implement, verify, tick ROADMAP |

## Subagents (`.claude/agents/`)

- `test-writer` — writes/extends Vitest specs for a given file; use in parallel with implementation.
- `angular-reviewer` — read-only review of a diff against AGENTS.md + rules; run before committing UI work.
- `architect` — read-only: layer/contract impact of a proposed change, drafts an ADR if needed.

Parallelise independent slices by layer (import / domain / data-access / one feature each): they never share
files. Shared contracts (`domain/model`) are changed first, by the main session, before fanning out.

## MCP

`.mcp.json` registers the Angular CLI MCP server (`get_best_practices`, `search_documentation`,
`find_examples`). Prefer it over memory for Angular 21 APIs.
