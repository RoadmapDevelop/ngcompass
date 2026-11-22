# ARC-40 — Define AnalyzerProvider contract and deterministic diagnostic deduplication

| Field | Value |
| --- | --- |
| **Epic** | [Epic 8 — Product Extensions (Optional / Post-Core)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P2 |
| **Status** | Todo |
| **Dependencies** | `ARC-34` |

## Context & Goal

Allow native NgCompass rules and external analyzers (Oxlint, Angular ESLint) to coexist in one normalized `Diagnostic` stream with provenance and deterministic deduplication.

## Scope & Tasks

- [ ] Define `AnalyzerProvider` contract in `src/core` / `src/integrations`.
- [ ] Implement deterministic overlap/deduplication policy in `DiagnosticAggregator` preserving provenance and canonical rule ownership.
- [ ] Add unit tests with fake external providers verifying deduplication, ordering, and provenance.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Zero impact when no external providers are configured.

## Guidelines Compliance (`GUIDELINES.md`)

- Integrations must not import analysis internals (`architecture-redesign.md`).

## Acceptance Criteria (Definition of Done)

- [ ] External diagnostics normalize cleanly into Console/JSON/SARIF/HTML and baseline matching.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

