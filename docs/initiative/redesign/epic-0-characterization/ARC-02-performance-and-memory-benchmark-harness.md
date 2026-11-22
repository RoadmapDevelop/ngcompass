# ARC-02 — Cold, warm, type-aware, and peak-memory benchmark harness

| Field | Value |
| --- | --- |
| **Epic** | [Epic 0 — Characterization, Parity & Safety Net](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-01` |

## Context & Goal

`GUIDELINES.md` §8 treats performance as a hard architectural constraint: a cleaner architecture is not an improvement if it regresses cold/warm speed or memory. We need repeatable baselines before touching the engine or planner.

## Scope & Tasks

- [ ] Create a repeatable benchmark script/harness running against a representative medium-to-large Angular fixture corpus.
- [ ] Measure and emit structured JSON metrics for: cold syntax-only run, warm cached run, incremental single-file change run, type-aware run, and peak RSS/heap memory.
- [ ] Record baseline measurements and define comparison thresholds (reporting regressions clearly without brittle hardcoded wall-clock ceilings across different machines).
- [ ] Pair every benchmark run with diagnostic count/fingerprint parity verification.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Diagnostic output on benchmark corpus matches `ARC-01` golden fingerprints.
- Establishes measurable baseline so zero unapproved performance regression slips in during Epics 1–7.

## Guidelines Compliance (`GUIDELINES.md`)

- Follow `GUIDELINES.md` §8: measure cold, warm/incremental, peak memory, and diagnostic consistency together.
- Do not add new third-party dependencies unless clearly justified (`GUIDELINES.md` §12).

## Acceptance Criteria (Definition of Done)

- [ ] Single command runs cold, warm, incremental, and type-aware benchmarks and outputs a comparable JSON report.
- [ ] Baseline results are documented and reproducible locally and in CI.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

