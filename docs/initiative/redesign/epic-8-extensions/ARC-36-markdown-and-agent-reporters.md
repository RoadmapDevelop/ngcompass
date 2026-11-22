# ARC-36 — Add Markdown and AI-agent-oriented reporters

| Field | Value |
| --- | --- |
| **Epic** | [Epic 8 — Product Extensions (Optional / Post-Core)](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P2 |
| **Status** | Todo |
| **Dependencies** | `ARC-34` |

## Context & Goal

Validate reporter extensibility by adding Markdown (for PR comments/summaries) and concise structured agent output formats without touching the analysis engine.

## Scope & Tasks

- [ ] Implement `MarkdownReporter` and `AgentReporter` consuming only the core `AnalysisResult` / `Diagnostic` contract.
- [ ] Register them in the CLI composition root (`--format markdown`, `--format agent`).
- [ ] Add deterministic snapshot/contract tests for both reporters.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Existing `console`, `json`, `sarif`, and `html` reporters are untouched.

## Guidelines Compliance (`GUIDELINES.md`)

- Reporters never read the filesystem or analysis internals (`GUIDELINES.md` §5).

## Acceptance Criteria (Definition of Done)

- [ ] New reporters ship with zero changes to `src/analysis` or `src/rules`.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

