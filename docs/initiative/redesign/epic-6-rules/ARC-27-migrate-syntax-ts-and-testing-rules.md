# ARC-27 — Migrate remaining syntax-only TypeScript and testing rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Migrate All 48 Built-in Rules (Vertical Slice First)](./EPIC.md) |
| **Size** | `L` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-26` |

## Context & Goal

Migrate syntax-only TypeScript rules across `correctness` and `testing` to self-contained `RuleDefinition`s, separating truly framework-independent rules into `rules/shared` and Angular rules into `rules/angular`.

## Scope & Tasks

- [x] Migrate all syntax-only TypeScript and testing rules to `RuleDefinition` declaring exact capabilities (`typescript.ast`, etc.).
- [x] Place genuinely framework-independent rules under `rules/shared/` and Angular-specific rules under `rules/angular/`.
- [x] Move each rule’s recommendation entry out of `packages/rules/src/recommendations.ts` into its own `RuleDefinition` metadata.
- [x] Ensure every migrated rule has valid, invalid, and edge-case fixtures.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- 100% identical rule IDs, severities, presets, messages, and fingerprints for every migrated rule.

## Guidelines Compliance (`GUIDELINES.md`)

- Only move a rule to `rules/shared/` when semantics and false-positive behavior are proven framework-independent (`architecture-redesign.md`).
- All files ≤300 lines (`GUIDELINES.md` §3.1).

## Acceptance Criteria (Definition of Done)

- [x] All migrated syntax/testing rules pass unit, fixture, and golden parity (`ARC-01`) suites.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

