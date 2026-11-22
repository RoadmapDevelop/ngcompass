# ARC-26 — Vertical slice: migrate 3 reference rules end-to-end and decompose rule-utils.ts

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Migrate All 48 Built-in Rules (Vertical Slice First)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-24` |

## Context & Goal

Per `GUIDELINES.md` §15 ("Migrate one vertical slice"), before batch-migrating 48 rules we must prove ergonomics, performance, and full parity on 1 representative rule per major capability class (1 syntax TS rule, 1 Angular template rule, 1 type-aware rule). Also audit finding: `packages/rules/src/rule-utils.ts` (684 LOC) is a catch-all utility grab-bag.

## Scope & Tasks

- [ ] Migrate 3 reference rules (1 syntax TS, 1 Angular template, 1 Angular type-aware) to self-contained `RuleDefinition` folders (`index.ts`, `rule.ts`, optional `options.ts`) with embedded metadata & recommendation text, and matching unit tests/fixtures under `tests/unit/rules/` and `tests/fixtures/rules/` per [folder-structure.md](../folder-structure.md).
- [ ] Run all 3 end-to-end through `AnalysisCoordinator` → `AnalysisArtifactStore` → `Diagnostic` → Console/JSON/SARIF/HTML reporters without legacy shims.
- [ ] Begin decomposing `rule-utils.ts` (684 LOC) into focused, domain-named helpers (e.g., decorator inspection, RxJS call matching, template expression helpers), each ≤300 lines.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- All 3 migrated reference rules emit byte-identical diagnostics, fingerprints, recommendations, and reporter outputs compared to `ARC-01`.
- Benchmarks confirm zero overhead vs legacy rule wrappers.

## Guidelines Compliance (`GUIDELINES.md`)

- Proves the vertical slice from `GUIDELINES.md` §15 before bulk migration.
- Every new rule file and extracted helper ≤300 lines (`GUIDELINES.md` §3.1).

## Acceptance Criteria (Definition of Done)

- [ ] All 3 reference rules run natively with zero shim involvement and pass golden + benchmark gates.
- [ ] Pattern is documented as the template for `ARC-27`..`ARC-29`.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

