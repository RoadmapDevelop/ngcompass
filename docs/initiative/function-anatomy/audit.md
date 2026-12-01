# Function Anatomy Baseline Audit (`src/`)

- **Measured against:** `src/**/*.ts` (excluding `tests/`, `dist/`, generated files)
- **Scope:** 531 TypeScript files · 1,663 block-bodied functions and methods
- **Companion plan:** [README.md](./README.md)

---

## Module Summary

| Module | Files | Functions | >30 lines | >40 lines | >3 params | >2 nesting | Max length |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `analysis` | 130 | 523 | 98 | 68 | 61 | 50 | 236 |
| `rules` | 135 | 292 | 54 | 31 | 2 | 28 | 114 |
| `application` | 71 | 217 | 42 | 24 | 23 | 17 | 85 |
| `infrastructure` | 26 | 142 | 19 | 14 | 0 | 1 | 208 |
| `reporters` | 39 | 194 | 18 | 14 | 5 | 4 | 238 |
| `cli` | 14 | 69 | 22 | 12 | 2 | 0 | 241 |
| `frameworks` | 13 | 66 | 14 | 10 | 4 | 6 | 93 |
| `core` | 68 | 89 | 10 | 6 | 1 | 3 | 93 |
| `languages` | 30 | 65 | 6 | 1 | 2 | 1 | 85 |
| `testing` | 4 | 6 | 1 | 1 | 0 | 0 | 44 |
| `integrations` | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **531** | **1,663** | **284** | **181** | **100** | **110** | **241** |

---

## Final Post-Initiative Audit (After FNA-22)

Measured via `pnpm check:anatomy` across all handwritten production files under `src/**/*.ts`:

| Module | Files | Functions | >30 lines | >40 lines | >3 params | >2 nesting | >10 cc | Missing Return | Gated Violations | Max length |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `analysis` | 134 | 671 | 58 | 0 | 0 | 0 | 0 | 0 | 0 | 40 |
| `application` | 71 | 291 | 25 | 0 | 0 | 0 | 0 | 0 | 0 | 40 |
| `cli` | 15 | 98 | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 39 |
| `core` | 68 | 102 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 40 |
| `frameworks/angular` | 13 | 85 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 40 |
| `infrastructure` | 26 | 134 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 39 |
| `integrations` | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `languages` | 30 | 69 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 34 |
| `reporters` | 40 | 259 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 40 |
| `root` | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `rules` | 135 | 371 | 23 | 0 | 0 | 0 | 0 | 0 | 0 | 39 |
| `testing` | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 27 |
| **Total** | **538** | **2,084** | **155** | **0** | **0** | **0** | **0** | **0** | **0** | **40** |

### Before vs. After Summary

| Metric | Baseline (Epic 0) | Final (Epic 7) | Delta |
| --- | ---: | ---: | ---: |
| Production files | 531 | 538 | +7 |
| Functions / methods | 1,663 | 2,084 | +421 |
| `>30` lines (review band) | 284 | 155 | -129 (-45%) |
| `>40` lines (gated) | 181 | 0 | -181 (-100%) |
| `>3` parameters (gated) | 100 | 0 | -100 (-100%) |
| `>2` nesting depth (gated) | 110 | 0 | -110 (-100%) |
| Max function length | 241 | 40 | -201 (-83%) |
| Legacy debt manifest entries | 339 | 0 | -339 (-100%) |
| Permanent exceptions | 0 | 0 | 0 |

---

## Notable Hotspots by Module

### `analysis` (Epic 3)
- `src/analysis/execution/single-pass-engine.ts` — `runSinglePassAnalysis` (215L, nest=3), `dispatchTemplateHandlers` (49L, 7 params, nest=5)
- `src/analysis/artifacts/cached-artifact-store.ts` — `createCachedArtifactStore` (236L factory)
- `src/analysis/artifacts/artifact-store.ts` — `createAnalysisArtifactStore` (205L factory)
- `src/analysis/execution/definition-executor.ts` — `executeDefinitionsOnArtifacts` (126L, 4 params, nest=5)
- `src/analysis/strategies/type-aware-child-runner.ts` — `executeTypeAwareChunkInChildProcess` (145L)
- `src/analysis/strategies/type-aware-process-strategy.ts` — `runChunkWithResume` (75L, 8 params, nest=4)
- `src/analysis/analysis/kernel-runner.ts` — `runKernelAnalysis` (118L, nest=5)

### `rules` (Epic 5)
- `src/rules/resolution/resolver.ts` — `resolveRules` (114L, nest=3)
- `src/rules/resolution/loader.ts` — `resolveExtendsChain` (40L, 4 params, nest=3)
- `src/rules/angular/ssr/no-document-access/rule.ts` — `onNode` (70L, nest=5), `collectBrowserGuardVars` (39L, nest=5)
- `src/rules/inspection/rxjs-patterns.ts` — `collectAllRxjsAliases` (42L, nest=5), `collectRxjsAliases` (33L, nest=4)
- `src/rules/angular/template/template-no-async-pipe-duplication/rule.ts` — `stringifyExpr` (72L)
- `src/rules/angular/reactivity/signal-prefer-computed-over-sync-effect/rule.ts` — `classifyCall` (59L)

### `application` (Epic 4)
- `src/application/use-cases/analyze/steps.ts` — `runAnalysisStep` (59L, **13 params**)
- `src/application/use-cases/analyze/baseline.ts` — `applyBaselineStep` (55L, **8 params**)
- `src/application/baseline/matching/apply.ts` — `applyBaseline` (66L, 4 params, nest=4)
- `src/application/baseline/serialization/format.ts` — `parseBaseline` (83L, nest=3)
- `src/application/configuration/health/checks/paths.ts` — `validatePaths` (85L, nest=3)
- `src/application/configuration/health/validator.ts` — `validateConfiguration` (48L, 6 params), `runSemanticChecks` (56L, 5 params)
- `src/application/configuration/plugin-loader.ts` — `loadSinglePlugin` (54L, 4 params, nest=4)

### `infrastructure` (Epic 2)
- `src/infrastructure/cache/caches/result-cache.ts` — `createResultCache` (208L factory), `hasMany` (30L, nest=3)
- `src/infrastructure/cache/drivers/atomic.ts` — `createAtomicDriver` (112L factory)
- `src/infrastructure/cache/drivers/json-file.ts` — `createJsonFileDriver` (110L factory)
- `src/infrastructure/cache/drivers/packed.ts` — `createPackedFileDriver` (88L factory)
- `src/infrastructure/cache/runtime/context.ts` — `createCacheContext` (81L factory)
- `src/infrastructure/workers/node-worker-port.ts` — `run` (66L), inline worker handler (58L)

### `frameworks` (Epic 2)
- `src/frameworks/angular/semantics/angular-type-index.ts` — `createAngularTypeIndex` (93L factory)
- `src/frameworks/angular/semantics/type-aware-context.ts` — `createTypeAwareAnalysisContext` (81L, 5 params), `loadTypeScriptProgram` (45L, 4 params)
- `src/frameworks/angular/project/ngmodule-map-builder.ts` — `buildNgModuleMap` (74L, nest=5)
- `src/frameworks/angular/project/import-graph-builder.ts` — `buildImportGraphs` (68L, nest=5)
- `src/frameworks/angular/project/component-graph-builder.ts` — `extractDecoratorAssetPaths` (49L, 4 params, nest=4), `buildComponentGraph` (48L, nest=3)

### `reporters` & `cli` (Epic 6)
- `src/cli/commands/analyze.ts` — `registerAnalyzeCommand` (241L), inline action handler (195L)
- `src/cli/commands/circular.ts` — `registerCircularCommand` (125L), inline action handler (105L)
- `src/cli/commands/graph.ts` — `registerGraphCommand` (109L), inline action handler (89L)
- `src/cli/commands/complexity.ts` — `registerComplexityCommand` (103L), inline action handler (78L)
- `src/reporters/html/template.ts` — `buildHtml` (238L, 5 params)
- `src/reporters/html/script.ts` — `buildScript` (121L)
- `src/reporters/html/charts.ts` — `buildSeverityChart` (71L)
- `src/reporters/html/view-model.ts` — `bucketFiles` (49L, nest=3)
- `src/reporters/console/console-reporter.ts` — `report` (71L)
- `src/reporters/formatting/code-frame.ts` — `renderCodeFrame` (61L, 4 params)

### `core`, `languages`, `testing` (Epic 1)
- `src/core/ports/memory-ports.ts` — `createMemoryFileSystemPort` (93L), `listDirectChildren` (35L, nest=3)
- `src/core/utils/stable-serialize.ts` — `stableSerialize` (82L, nest=4)
- `src/core/ast/source-location-map.ts` — `generateLocationMap` (55L), `visit` (41L)
- `src/languages/context/analysis-context.ts` — `createAnalysisContext` (85L)
- `src/languages/visitor.ts` — `walkProgram` (37L, nest=5)
- `src/languages/analyzers/template-analyzer.ts` — `visitBlock` (36L, 4 params), `visitAttributes` (28L, 4 params)
- `src/testing/fake-framework.ts` — `createFakeFrameworkAdapter` (44L)

---

## Recurring Anti-Patterns Identified

1. **Multi-parameter orchestration signatures (5–13 params):** Especially in `application/use-cases/analyze/` and `analysis/strategies/`. Fix by grouping cohesive concepts into named `readonly` parameter objects.
2. **Monolithic closure factories (80–236L):** In `infrastructure/cache/`, `analysis/artifacts/`, `frameworks/angular/semantics/`, and `core/ports/`. Fix by extracting cohesive module-private helpers and keeping the factory focused on wiring state + returning the port object.
3. **Deeply nested AST/graph traversals (nest=4–5):** In `analysis/execution/`, `frameworks/angular/project/`, `languages/visitor.ts`, and `rules/`. Fix with guard clauses, early returns, and single-level extraction.
4. **Inline CLI action closures (78–195L):** In `src/cli/commands/`. Fix by separating option registration from action execution handlers and keeping business logic in `src/application/`.
