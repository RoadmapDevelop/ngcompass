# ARC-29 — Migrate reactivity, performance, modern-api, security, SSR, and project-level rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Migrate All 48 Built-in Rules (Vertical Slice First)](./EPIC.md) |
| **Size** | `L` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-26` |

## Context & Goal

Migrate all remaining type-aware and cross-file/project-context rules (`reactivity`, `performance`, `modern-api`, `security`, `ssr`, and type-aware `correctness` rules) to `RuleDefinition`.

## Scope & Tasks

- [x] Migrate remaining type-aware and project-context rules under `rules/angular/`, declaring `angular.type-checker` and/or `angular.project` capabilities (marking optional capabilities explicitly where graceful fallback exists).
- [x] Finish decomposing `rule-utils.ts` (684 LOC) and remove it from the `ARC-03` exception manifest.
- [x] Finish moving all remaining entries out of `recommendations.ts` (315 LOC) into individual rule definitions.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- All type-aware, SSR, reactivity, security, performance, and modern-api rules match `ARC-01` golden fingerprints identically.
- Type-aware benchmark and peak memory match `ARC-02`.

## Guidelines Compliance (`GUIDELINES.md`)

- Verify rules declare `minAngularVersion` accurately and respect existing version gating.
- No remaining catch-all `rule-utils.ts` or centralized `recommendations.ts` grab-bags (`GUIDELINES.md` §3.1).

## Acceptance Criteria (Definition of Done)

- [x] All 48 built-in rules are now implemented as `RuleDefinition`s.
- [x] Both `rule-utils.ts` and `recommendations.ts` are removed from the 300-line exception manifest.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

