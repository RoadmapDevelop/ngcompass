# Epic 7 — Single-Package Consolidation & Remaining Oversized Files

- **Phase:** Phase 7
- **Status:** Done
- **Estimated Effort:** 5–7 dev-days (2–3 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Consolidate the 11 workspace packages into one `ngcompass` npm package with strictly enforced internal module boundaries, finish clearing the remaining legacy >300-line files (`html-reporter.ts`, `console-reporter.ts`, `baseline.ts`, `complexity.ts`), and unify build/test/release pipelines.

## Functional Parity Gate

> Installed `ngcompass` binary, all 10 commands, all reporters, baseline files, config discovery, and programmatic exports work identically (with optional temporary compatibility re-export shims for deprecated `@ngcompass/*` packages during migration window).

## Exit Criterion

Users install one `ngcompass` npm package with one coordinated version, all internal module boundaries and ≤300-line rules pass CI with zero legacy exceptions, and every CLI command/output matches `ARC-01`.

## Tickets (4)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-31`](./ARC-31-decompose-remaining-oversized-reporters-and-cli.md) | Decompose remaining >300-line reporter and CLI files | `M` | P1 | `ARC-30` | Done |
| [`ARC-32`](./ARC-32-scaffold-unified-ngcompass-package-layout.md) | Scaffold unified ngcompass package structure and subpath exports | `M` | P1 | `ARC-31` | Done |
| [`ARC-33`](./ARC-33-migrate-internal-modules-and-enforce-boundaries.md) | Move internal modules & tests into single package and enforce deep-import rules | `L` | P1 | `ARC-32` | Done |
| [`ARC-34`](./ARC-34-unify-build-and-single-version-release-pipeline.md) | Unify build, smoke validation, and single-version npm release pipeline | `M` | P1 | `ARC-33` | Done |

## Epic Verification Checklist

- [x] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [x] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [x] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [x] Architecture & 300-line structure checks (`ARC-03`) pass.
- [x] Epic Exit Criterion verified.

