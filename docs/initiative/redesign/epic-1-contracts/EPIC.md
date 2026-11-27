# Epic 1 — Stable Core Contracts

- **Phase:** Phase 1
- **Status:** In Progress
- **Estimated Effort:** 4–5 dev-days (2 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Introduce framework-neutral, contract-first core abstractions (`Diagnostic`, `CapabilityToken`, `RuleDefinition`, `FrameworkAdapter`, `AnalysisRequest`/`Result`) alongside compatibility shims so all 48 existing rules continue operating identically.

## Functional Parity Gate

> Existing `RuleResult`, `AnalysisResult`, CLI flags, JSON/SARIF payloads, and all 48 rules produce byte-equivalent behavior via compatibility adapters.

## Exit Criterion

Core contracts are defined, tested, and wired through compatibility adapters with 100% golden parity and zero user-visible changes.

## Tickets (4)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-04`](./ARC-04-core-diagnostic-and-analysis-contracts.md) | Define core Diagnostic, SourceLocation, AnalysisRequest, and AnalysisResult contracts | `M` | P0 | `ARC-01`, `ARC-03` | Done |
| [`ARC-05`](./ARC-05-typed-capability-token-contracts.md) | Define typed namespaced CapabilityToken and capability registry contracts | `S` | P0 | `ARC-04` | Done |
| [`ARC-06`](./ARC-06-rule-definition-contract-and-legacy-shim.md) | Define self-contained RuleDefinition contract and legacy rule compatibility shim | `M` | P0 | `ARC-04`, `ARC-05` | Todo |
| [`ARC-07`](./ARC-07-framework-adapter-contracts.md) | Define FrameworkAdapter and FrameworkDetection contracts | `S` | P0 | `ARC-05`, `ARC-06` | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

