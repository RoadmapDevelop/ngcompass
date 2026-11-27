# ARC-06 — Define self-contained RuleDefinition contract and legacy rule compatibility shim

| Field | Value |
| --- | --- |
| **Epic** | [Epic 1 — Stable Core Contracts](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-04`, `ARC-05` |

## Context & Goal

Rule metadata, execution, options, and recommendations are currently split across `rule.ts`, `register-all.ts`, `presets/`, and `recommendations.ts`. A unified `RuleDefinition` contract makes each rule a single source of truth while preserving single-pass streaming performance.

## Scope & Tasks

- [x] Define `RuleDefinition<TOptions>`, `RuleMetadata` (`CoreRuleMetadata`), `RuleRequirements`, and single-pass `RuleHandler` (`RuleVisitor`) contracts aligned with `architecture-redesign.md` and `GUIDELINES.md` §7.
- [x] Preserve single-pass streaming dispatch (rules observe pre-filtered AST/template nodes without running their own traversal) so hot-path performance stays intact.
- [x] Build a compatibility adapter wrapping existing legacy rules as `RuleDefinition` instances (and vice versa during transition).
- [x] Add unit tests proving wrapped legacy rules produce identical diagnostics, options handling, and metadata.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- All 48 existing rules remain runnable through the compatibility adapter with identical IDs, options, severities, and diagnostic output.
- Single-pass AST traversal guarantee is preserved.

## Guidelines Compliance (`GUIDELINES.md`)

- No per-rule filesystem, console, or global-state access in `RuleCreationContext` (`GUIDELINES.md` §7).
- Keep hot-path handler dispatch allocation-minimal (`GUIDELINES.md` §8).

## Acceptance Criteria (Definition of Done)

- [x] Compatibility adapter passes unit tests across syntax, template, style, and type-aware rule shapes.
- [x] Golden suite (`ARC-01`) passes with zero regressions.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

