# FNA-02 — Ratchet CI gate and reviewed exception manifest

| Field | Value |
| --- | --- |
| **Epic** | [Epic 0 — Automated Audit, Ratchet & Exception Policy](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `FNA-01` |

## Context & Goal

Prevent regressions while Epics 1–6 refactor existing modules. Modeled on `ARC-03`'s 300-line structure gate, CI must fail on *new* function-anatomy violations and prevent existing legacy violations from growing worse.

## Scope & Tasks

- [ ] Generate `tests/architecture/function-anatomy-exceptions.json` seeded with the current baseline violations, tagged with their target `FNA-*` ticket ID and current metric values (`length`, `params`, `nesting`, `complexity`).
- [ ] Define a clear `permanentExceptions` section for justified cases where splitting would reduce clarity or performance (e.g., large HTML/script template literals, exhaustive switch dispatchers), requiring a short `rationale` field.
- [ ] Add `tests/architecture/function-anatomy.spec.ts` enforcing:
  - No new unapproved violations in `src/`.
  - No legacy entry may exceed its recorded baseline metric (strict ratchet).
  - No stale manifest entries referencing removed/fixed functions (forces manifest cleanup on every PR).
- [ ] Wire into `pnpm test` and CI workflow.

## Functional Parity Requirements

- Zero runtime or CLI behavior changes.

## Acceptance Criteria (Definition of Done)

- [ ] Adding a test function with >40 lines, >3 params, or >2 nesting fails `tests/architecture/function-anatomy.spec.ts`.
- [ ] Fixing a legacy function and leaving its stale entry in the manifest fails the test until removed.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
