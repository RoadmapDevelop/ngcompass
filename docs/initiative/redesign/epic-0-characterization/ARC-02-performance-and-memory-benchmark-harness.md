# ARC-02 — Cold, warm, type-aware, and peak-memory benchmark harness

| Field | Value |
| --- | --- |
| **Epic** | [Epic 0 — Characterization, Parity & Safety Net](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-01` |

## Context & Goal

`GUIDELINES.md` §8 treats performance as a hard architectural constraint: a cleaner architecture is not an improvement if it regresses cold/warm speed or memory. We need repeatable baselines before touching the engine or planner.

## Scope & Tasks

- [x] Create a repeatable benchmark script/harness running against a representative medium-to-large Angular fixture corpus.
- [x] Measure and emit structured JSON metrics for: cold syntax-only run, warm cached run, incremental single-file change run, type-aware run, and peak RSS/heap memory.
- [x] Record baseline measurements and define comparison thresholds (reporting regressions clearly without brittle hardcoded wall-clock ceilings across different machines).
- [x] Pair every benchmark run with diagnostic count/fingerprint parity verification.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Diagnostic output on benchmark corpus matches `ARC-01` golden fingerprints.
- Establishes measurable baseline so zero unapproved performance regression slips in during Epics 1–7.

## Guidelines Compliance (`GUIDELINES.md`)

- Follow `GUIDELINES.md` §8: measure cold, warm/incremental, peak memory, and diagnostic consistency together.
- Do not add new third-party dependencies unless clearly justified (`GUIDELINES.md` §12).

## Acceptance Criteria (Definition of Done)

- [x] Single command runs cold, warm, incremental, and type-aware benchmarks and outputs a comparable JSON report.
- [x] Baseline results are documented and reproducible locally and in CI.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

## Usage & Recorded Baseline

Run commands from the repository root:

```bash
pnpm benchmark                  # Run all 4 scenarios and print JSON report
pnpm benchmark:compare          # Run and compare against tests/performance/baseline.json
pnpm benchmark:update-baseline  # Re-record tests/performance/baseline.json (requires parity pass)
```

Recorded pre-redesign baseline (`tests/performance/baseline.json`, 40 features / 161 source files, 3 iterations, Node `v24.11.1`, Windows x64, 12-core i7-10750H):

| Scenario | Median (ms) | Peak RSS (MiB) | Diagnostics | Relative to Cold |
| --- | ---: | ---: | ---: | ---: |
| `cold-syntax` | `3286.07` | `107.9` | `20` (`10E / 10W`) | `1.00x` |
| `warm-cached` | `2134.73` | `108.5` | `20` (`10E / 10W`) | `0.65x` |
| `incremental-single-file` | `2346.22` | `108.1` | `21` (`11E / 10W`) | `0.714x` |
| `type-aware` | `5014.29` | `108.0` | `60` (`10E / 50W`) | `1.53x` |

