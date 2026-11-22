# NgCompass Repository Architecture Audit (Baseline)

**Date:** 2026-11-22  
**Branch:** `poc_archiecture_redesign`  
**Standard:** [GUIDELINES.md](../../../GUIDELINES.md) & [architecture-redesign.md](../architecture-redesign.md)

## 1. Codebase Metrics

| Package | Src Files | Src Lines | Test Files |
| --- | ---: | ---: | ---: |
| `ast` | 24 | 1,118 | 9 |
| `baseline` | 13 | 631 | 6 |
| `cache` | 26 | 1,333 | 11 |
| `cli` | 26 | 2,858 | 8 |
| `common` | 33 | 1,036 | 4 |
| `config` | 34 | 2,099 | 9 |
| `engine` | 50 | 5,810 | 20 |
| `planner` | 25 | 2,517 | 6 |
| `reporters` | 21 | 3,750 | 6 |
| `rules` | 77 | 5,902 | 15 |
| `scanner` | 15 | 943 | 7 |
| **Total (excl. `site`)** | **344** | **27,997** | **101** |

- **Built-in rules:** 48 (`correctness`: 19, `reactivity`: 7, `modern-api`: 6, `performance`: 5, `testing`: 4, `template`: 3, `security`: 2, `ssr`: 2)
- **CLI commands:** 10 (`analyze`, `baseline`, `cache`, `circular`, `complexity`, `config`, `graph`, `init`, `rules`, `visualize`)
- **Reporters:** 9 (`console`, `json`, `sarif`, `html`, `rules`, `baseline`, `cache`, `config`, `unit-diagram`)

## 2. Strengths Already in Place

- `@ngcompass/common` is a clean leaf package (zero internal workspace dependencies, zero `node:fs`, zero `@angular/*`).
- **97% of source files (334 / 344)** already satisfy the ≤300 physical lines review gate.
- Built-in rules operate as passive single-pass observers rather than performing per-rule AST traversals.
- Static `package.json` dependency graph is acyclic.

## 3. Boundary & Coupling Violations to Fix

| Severity | Finding | Location(s) | Target Ticket |
| --- | --- | --- | --- |
| **High** | Implicit runtime cycle: `engine` dynamically resolves worker scripts inside `@ngcompass/rules` | `packages/engine/src/execution/orchestrator.ts:835`, `packages/engine/src/execution/worker-pool.ts:219` | `ARC-11` |
| **High** | `@ngcompass/rules` imports `@ngcompass/planner` and `node:fs/promises` because workers & loader live in `rules` | `packages/rules/src/execution/execution-worker.ts`, `type-aware-worker.ts`, `models/execution-worker.ts`, `resolution/loader.ts` | `ARC-11` |
| **High** | Global mutable state in registry and rule executor | `packages/rules/src/registry/rule-registry.ts` (`getGlobalRegistry`), `packages/engine/src/execution/rule-executor.ts` (`configureRuleExecutor`) | `ARC-13`, `ARC-14` |
| **High** | Reporters read the filesystem directly and import `@ngcompass/cache` | `packages/reporters/src/formatting/code-frame.ts`, `reporters/html-reporter.ts`, `models/reporter.ts`, `reporters/cache.ts` | `ARC-21` |
| **Medium** | Engine and planner embed Angular-specific knowledge & direct `node:fs` access | `packages/engine/src/context/angular-type-index.ts`, `project-context-builder.ts`, `packages/planner/src/resource-discovery/decorator-references.ts` | `ARC-08`, `ARC-09`, `ARC-21`, `ARC-23` |
| **Medium** | Manual central rule registration & recommendation table | `packages/rules/src/registry/register-all.ts`, `packages/rules/src/recommendations.ts` | `ARC-27`–`ARC-30` |
| **Low** | Generic `utils` folders & multi-word capability dirs | `common/src/utils`, `config/src/utils`, `rules/src/rule-utils.ts`, `planner/*-*` | `ARC-26`, `ARC-29`, `ARC-32` |

## 4. Oversized Files Manifest (>300 Physical Lines)

Seed list for the automated structure gate in `ARC-03`. Goal: shrink this list to **0** by the end of Epic 7.

| Lines | File | Target Ticket |
| ---: | --- | --- |
| 1,765 | `packages/reporters/src/reporters/html-reporter.ts` | `ARC-31` |
| 857 | `packages/engine/src/execution/orchestrator.ts` | `ARC-20` |
| 684 | `packages/rules/src/rule-utils.ts` | `ARC-26`, `ARC-29` |
| 615 | `packages/planner/src/plan-building/builder.ts` | `ARC-23` |
| 478 | `packages/engine/src/context/project-context-builder.ts` | `ARC-08` |
| 423 | `packages/reporters/src/reporters/console-reporter.ts` | `ARC-31` |
| 398 | `packages/scanner/src/discovery/scan.ts` | `ARC-21` |
| 378 | `packages/cli/src/commands/baseline.ts` | `ARC-31` |
| 346 | `packages/cli/src/commands/complexity.ts` | `ARC-31` |
| 315 | `packages/rules/src/recommendations.ts` | `ARC-29` |

