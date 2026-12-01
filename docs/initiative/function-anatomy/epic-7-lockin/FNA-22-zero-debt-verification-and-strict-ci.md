# FNA-22 — Zero-debt verification, permanent-exception review, and strict CI lock-in

| Field | Value |
| --- | --- |
| **Epic** | [Epic 7 — Zero-Debt Lock-In](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `FNA-03`–`FNA-21` |

## Context & Goal

Once Epics 1–6 have burned down all module-level legacy entries, remove the temporary `legacyDebt` allowance from `tests/architecture/function-anatomy-exceptions.json` and verify full-repository compliance and performance parity.

## Scope & Tasks

- [x] Confirm `legacyDebt` in `tests/architecture/function-anatomy-exceptions.json` is completely empty and remove the legacy-debt code path from `tests/architecture/function-anatomy.spec.ts`.
- [x] Review every entry in `permanentExceptions` to confirm it is genuinely justified (e.g., template literal, exhaustive switch) and documented with a rationale.
- [x] Run full verification suite: `pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm check:anatomy`, `pnpm validate:packages`, and benchmark comparison against Epic 0 baseline.
- [x] Update [audit.md](../audit.md) with final before/after metrics and mark all Epics Done in [README.md](../README.md).

## Functional Parity Requirements

- 100% golden parity across all 10 CLI commands, 48 built-in rules, and all reporters, with zero unapproved performance or memory regressions.

## Acceptance Criteria (Definition of Done)

- [x] Zero legacy function-anatomy debt remains anywhere in `src/`.
- [x] Strict CI gate passes with zero unapproved exceptions.
- [x] Final before/after audit numbers recorded in `docs/initiative/function-anatomy/audit.md`.
- [x] `pnpm build`, `pnpm typecheck`, `pnpm test`, and `pnpm validate:packages` exit `0`.
