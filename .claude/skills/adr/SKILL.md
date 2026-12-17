---
name: adr
description: Record an architecture decision as a numbered ADR in docs/adr. Use when a change adds a dependency, changes a layer rule, the DB schema or a contract, or picks between real alternatives — or when asked to "write an ADR" / "document this decision".
---

# Write an ADR

1. Next number = highest in `docs/adr/` + 1, zero-padded to 4 digits. File `NNNN-kebab-title.md`.
2. Copy `docs/adr/0000-template.md`. Status `Proposed` unless the user already decided (`Accepted`).
   Date = today.
3. Context: facts and constraints only. Decision: one imperative paragraph. Consequences: both what gets
   easier and what gets harder.
4. Superseding: set the old ADR's status to `Superseded by NNNN` (the only edit allowed to an old ADR).
5. Add a row to the table in `docs/adr/README.md`. If the decision changes a rule in AGENTS.md or
   docs/ARCHITECTURE.md, update those in the same change.
