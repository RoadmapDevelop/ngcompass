# ARC-39 — Surface Angular migration commands and version compatibility tiers in diagnostics

| Field | Value |
| --- | --- |
| **Epic** | [Epic 8 — Product Extensions (Optional / Post-Core)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P2 |
| **Status** | Todo |
| **Dependencies** | `ARC-34` |

## Context & Goal

Rules like standalone, control-flow, and signal migrations can surface official Angular CLI schematic commands (`ng generate @angular/core:...`) and version tiers directly via `Diagnostic.migration`.

## Scope & Tasks

- [ ] Populate `migration` metadata on applicable modern-api rules.
- [ ] Render actionable migration commands in Console, Markdown, HTML, and JSON/SARIF outputs (backward-compatibly as optional fields).
- [ ] Document Angular version compatibility tiers per rule.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Additive optional fields only; existing JSON/SARIF consumers remain 100% compatible.

## Guidelines Compliance (`GUIDELINES.md`)

- Prefer linking official Angular schematics over inventing competing transforms (`architecture-redesign.md`).

## Acceptance Criteria (Definition of Done)

- [ ] Contract tests verify optional migration metadata renders cleanly across reporters without breaking existing schemas.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

