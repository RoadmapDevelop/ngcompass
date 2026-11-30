# Epic 0 — Automated Audit, Ratchet & Exception Policy

- **Phase:** Phase 0
- **Status:** Done
- **Estimated Effort:** 1–2 dev-days
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Establish an automated AST-based function-anatomy audit script, a baseline legacy-debt manifest, and a ratchet CI check so no new function-anatomy regressions can enter `src/` while Epics 1–6 burn down existing debt.

## Functional Parity Gate

> Zero runtime or user-facing behavior changes; pure developer tooling and CI verification.

## Exit Criterion

`scripts/check-function-anatomy.mjs` and its architecture test run green in CI, failing immediately on any *new* function exceeding the agreed thresholds while tracking legacy entries in `tests/architecture/function-anatomy-exceptions.json`.

## Tickets (2)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-01`](./FNA-01-ast-function-anatomy-audit-script.md) | AST function-anatomy audit script and baseline report | `S` | P0 | None | Done |
| [`FNA-02`](./FNA-02-ratchet-ci-gate-and-exception-manifest.md) | Ratchet CI gate and reviewed exception manifest | `S` | P0 | `FNA-01` | Done |

## Epic Verification Checklist

- [x] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [x] Audit script accurately measures length, parameters, nesting depth, cyclomatic complexity, and explicit exported return types.
- [x] CI ratchet fails on newly introduced violations and enforces non-growth on legacy entries.
- [x] Epic Exit Criterion verified.
