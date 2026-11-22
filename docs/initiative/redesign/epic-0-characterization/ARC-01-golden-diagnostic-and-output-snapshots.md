# ARC-01 — Golden diagnostic, CLI, JSON, and SARIF characterization suite

| Field | Value |
| --- | --- |
| **Epic** | [Epic 0 — Characterization, Parity & Safety Net](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | None |

## Context & Goal

Before changing any package boundaries or internals, we need an automated behavioral safety net covering all existing CLI commands (`analyze`, `baseline`, `cache`, `circular`, `complexity`, `config`, `graph`, `init`, `rules`, `visualize`) and all 48 built-in rules.

## Scope & Tasks

- [ ] Create representative Angular fixture workspaces (standalone component app, NgModule app, template/style/RxJS/SSR/security violations, baseline file, custom config).
- [ ] Capture golden snapshots of normalized diagnostics (ruleId, severity, file, line/col, message, fingerprint), JSON output, SARIF output, and HTML report data payload.
- [ ] Add CLI contract tests verifying flags, stdout vs stderr separation, and exit codes across clean, warning, error, baseline-suppressed, and invalid-config runs.
- [ ] Add regression fixtures covering baseline-never-cached invariants (`applyBaseline` runs strictly after cache writes).

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- All 10 existing CLI commands and their exit codes are characterized and locked.
- All 48 existing rule IDs, severities, and diagnostic ordering are captured as golden references.
- JSON and SARIF output schemas and field stability are verified automatically.

## Guidelines Compliance (`GUIDELINES.md`)

- Place tests under clear `tests/regression/` or `tests/contract/` boundaries per `GUIDELINES.md` §10.
- Keep golden fixtures deterministic (normalize absolute paths and timestamps).
- Keep every new handwritten `.ts` helper file ≤300 physical lines (`GUIDELINES.md` §3.1).

## Acceptance Criteria (Definition of Done)

- [ ] Golden characterization suite runs via `pnpm test` and passes deterministically on Windows/Linux/macOS.
- [ ] Any unintentional change to diagnostic count, rule ID, location, ordering, JSON/SARIF schema, or exit code fails the suite immediately.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

