# Epic 6 — Migrate All 48 Built-in Rules (Vertical Slice First)

- **Phase:** Phase 6
- **Status:** In Progress
- **Estimated Effort:** 8–12 dev-days (3–5 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Validate the full new architecture end-to-end on a vertical slice first, then migrate all 48 built-in rules to self-contained `RuleDefinition`s split into `rules/shared` vs `rules/angular`, retiring `register-all.ts`, `rule-utils.ts`, `recommendations.ts`, and legacy compatibility shims.

## Functional Parity Gate

> Every single one of the 48 existing rule IDs produces identical diagnostics, locations, severities, options behavior, and fingerprints as `ARC-01`.

## Exit Criterion

All 48 built-in rules run natively on `RuleDefinition` with zero legacy shims, zero manual `register-all.ts`, full valid/invalid/edge fixtures, and 100% golden diagnostic parity.

## Tickets (5)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-26`](./ARC-26-vertical-slice-reference-rules-and-utils-split.md) | Vertical slice: migrate 3 reference rules end-to-end and decompose rule-utils.ts | `M` | P0 | `ARC-24` | Done |
| [`ARC-27`](./ARC-27-migrate-syntax-ts-and-testing-rules.md) | Migrate remaining syntax-only TypeScript and testing rules | `L` | P1 | `ARC-26` | Done |
| [`ARC-28`](./ARC-28-migrate-template-and-style-rules.md) | Migrate Angular template and style rules to RuleDefinition | `M` | P1 | `ARC-26` | Done |
| [`ARC-29`](./ARC-29-migrate-type-aware-and-project-rules.md) | Migrate reactivity, performance, modern-api, security, SSR, and project-level rules | `L` | P1 | `ARC-26` | Done |
| [`ARC-30`](./ARC-30-remove-register-all-and-legacy-shims.md) | Remove register-all.ts and legacy rule compatibility shims | `S` | P1 | `ARC-27`, `ARC-28`, `ARC-29` | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

