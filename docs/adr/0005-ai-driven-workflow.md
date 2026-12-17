# 0005 — AI-driven workflow with mechanical guards

- Status: Accepted
- Date: 2026-12-17

## Context

Most code here is written by AI agents. Agents are fast but drift: wrong layer, missing tests, stale
conventions. Prose rules alone are not enough.

## Decision

- `AGENTS.md` is the single source of conventions; `CLAUDE.md` imports it and adds Claude-specific bits.
- Path-scoped rules in `.claude/rules/`, recipes in `.claude/skills/`, focused subagents in `.claude/agents/`.
- Mechanical feedback beats prose: Prettier runs after every edit (PostToolUse hook), the architecture guard
  runs before every stop (Stop hook, exit 2 sends violations back), `npm run verify` is the definition of done,
  CI runs the same command.
- Work is queued in `docs/ROADMAP.md` as slices sized for one session.

## Consequences

- Structural mistakes are caught in the same turn, not in review.
- Hooks must stay fast (< 1 s) or they slow every turn.
- Conventions change in one place (`AGENTS.md`) — keep it short.
