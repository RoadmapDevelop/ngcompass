# ARC-04 — Define core Diagnostic, SourceLocation, AnalysisRequest, and AnalysisResult contracts

| Field | Value |
| --- | --- |
| **Epic** | [Epic 1 — Stable Core Contracts](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-01`, `ARC-03` |

## Context & Goal

Currently `packages/common` mixes legacy execution shapes with shared models. `architecture-redesign.md` and `GUIDELINES.md` §5–6 require stable, immutable, framework-neutral domain contracts for diagnostics, provenance, confidence, and analysis requests/results.

## Scope & Tasks

- [x] Define normalized `Diagnostic` contract (`fingerprint`, `ruleId`, `severity`, `category`, `tags`, `confidence`, `analysisKind`, `message`, `suggestion`, `location`, `relatedLocations`, `fix`, `migration`, `provenance`).
- [x] Define `AnalysisRequest` and `AnalysisResult` (`CoreAnalysisResult`) contracts.
- [x] Implement pure bidirectional compatibility mappers between legacy `RuleFailure`/`RuleResult` and the new `Diagnostic` contract so existing reporters and baseline matching continue working seamlessly.
- [x] Add unit tests verifying deterministic fingerprint preservation and lossless conversion.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Legacy `RuleResult` / `AnalysisResult` shapes and diagnostic fingerprints remain 100% unchanged for existing consumers.
- Baseline matching (`packages/baseline`) produces identical suppression results.

## Guidelines Compliance (`GUIDELINES.md`)

- Domain contracts must not import CLI, `node:fs`, cache, reporters, or `@angular/*` (`GUIDELINES.md` §5).
- Use `readonly`, discriminated unions, explicit exported return types, and zero `any` (`GUIDELINES.md` §6).

## Acceptance Criteria (Definition of Done)

- [x] Contracts compile under strict TypeScript and have unit tests covering mapping & determinism.
- [x] Golden suite (`ARC-01`) passes with zero diffs.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

