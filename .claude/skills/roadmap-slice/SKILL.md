---
name: roadmap-slice
description: Take the next slice from docs/ROADMAP.md and deliver it end to end — plan, implement by layer, test, verify, tick the box. Use for "take the next task", "continue the roadmap", "do M2", or a named roadmap item.
---

# Deliver a roadmap slice

1. **Pick** — the item the user named, else the first unchecked `- [ ]` in `docs/ROADMAP.md`. State it in one
   line. If it is bigger than one session, split it in ROADMAP.md first and take the first part.
2. **Plan** — for anything touching more than one layer, ask the `architect` subagent for impact + plan.
   Contract changes (`domain/model`, metric keys, DB schema) happen first, in the main session.
3. **Build in layer order** — domain/import (test first) → data-access → feature UI. Independent pieces with
   no shared files may go to parallel subagents (`test-writer` alongside implementation is the usual pair).
4. **Review** — `angular-reviewer` on the diff for UI/data-access work; fix what it confirms.
5. **Verify** — `npm run verify` green. Try the screen in the browser (`npm start`) for UI slices, with the
   sample data from `public/samples`.
6. **Close** — tick the item in `docs/ROADMAP.md` in the same commit; commit message: imperative subject,
   body with the why.
