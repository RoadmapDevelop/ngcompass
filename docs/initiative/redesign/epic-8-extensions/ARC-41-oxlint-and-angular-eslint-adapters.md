# ARC-41 — Implement optional Oxlint and Angular ESLint integration adapters

| Field | Value |
| --- | --- |
| **Epic** | [Epic 8 — Product Extensions (Optional / Post-Core)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P2 |
| **Status** | Todo |
| **Dependencies** | `ARC-40` |

## Context & Goal

Provide opt-in adapters for Oxlint and Angular ESLint so teams can combine NgCompass Angular semantic analysis with external linters in one unified report.

## Scope & Tasks

- [ ] Implement opt-in `OxlintAnalyzerProvider` and `AngularEslintAnalyzerProvider` under `src/integrations/`.
- [ ] Map external findings into `Diagnostic` with explicit `provenance.provider`, `analysisKind: "external-provider"`, and normalized locations/severities.
- [ ] Handle missing external binaries gracefully with actionable user-facing errors.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Opt-in only; default NgCompass runs require neither Oxlint nor Angular ESLint.

## Guidelines Compliance (`GUIDELINES.md`)

- Isolate external process execution behind adapters; handle errors cleanly without corrupting native findings (`GUIDELINES.md` §9).

## Acceptance Criteria (Definition of Done)

- [ ] Integration tests verify external output parsing, deduplication against native rules, and graceful failure when provider binary is absent.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

