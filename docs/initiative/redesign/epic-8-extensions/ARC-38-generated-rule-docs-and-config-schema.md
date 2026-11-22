# ARC-38 — Generate rule documentation, CLI catalog, and config JSON schema from RuleDefinition

| Field | Value |
| --- | --- |
| **Epic** | [Epic 8 — Product Extensions (Optional / Post-Core)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P2 |
| **Status** | Todo |
| **Dependencies** | `ARC-34` |

## Context & Goal

Eliminate documentation and config drift by generating rule docs, CLI listings, and config JSON schema directly from `RuleDefinition` metadata and options schemas.

## Scope & Tasks

- [ ] Build a generator script emitting rule catalog markdown/JSON and config JSON schema from `builtinRules`.
- [ ] Add a CI check verifying generated docs/schema are in sync with rule definitions.
- [ ] Keep generated outputs clearly separated from handwritten source files.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Existing valid `ngcompass` config files continue validating cleanly.

## Guidelines Compliance (`GUIDELINES.md`)

- Separate generated artifacts cleanly from handwritten source (`GUIDELINES.md` §2, §11).

## Acceptance Criteria (Definition of Done)

- [ ] All 48 rules appear accurately in generated docs and config schema; CI detects drift automatically.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

