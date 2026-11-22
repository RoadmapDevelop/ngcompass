# NgCompass Target Project Folder Structure

**Status:** Approved Canonical Blueprint  
**Initiative:** [NgCompass Architecture Redesign](./README.md) ([RFC](../architecture-redesign.md))  
**Governed by:** [GUIDELINES.md](../../../GUIDELINES.md)  
**Enforcement:** Automated via `ARC-03` (guardrails), `ARC-32`/`ARC-33` (consolidation & deep-import checks), and workspace agent skills.

> **Mandatory Compliance Rule:** Every redesign ticket (`ARC-01`–`ARC-41`) and follow-on rule-expansion ticket **must** place new files, modules, and tests according to this specification and obey the Allowed Dependency Matrix below.

---

## 1. Locked-in Structural Decisions

These four architectural decisions are finalized and apply across all epics:

1. **Dedicated `src/infrastructure/` module:** Concrete I/O adapters (`node:fs`, disk/memory cache drivers, worker threads/child processes, Git CLI, structured logging) live in top-level `src/infrastructure/` rather than inside `src/analysis/`. This keeps `src/analysis/` 100% pure, I/O-free, and trivially testable in memory.
2. **Strict `src/` vs `tests/` separation:** All handwritten tests and fixtures (including rule unit tests and valid/invalid rule fixtures) live under top-level `tests/` (mirroring `GUIDELINES.md` §10 and `ARC-33`). Production code under `src/` never contains `*.spec.ts` files or fixture folders.
3. **Single root `src/` package layout:** The repository consolidates into one published root npm package (`ngcompass`) with `src/` at the repository root (no `packages/ngcompass/` wrapper, removing workspace/turbo indirection once consolidated).
4. **Phased migration (Epics 1–6 → Epic 7):**
   - **During Epics 1–6:** Keep the existing `packages/*` workspace boundaries intact while decoupling code so every PR remains low-risk and passes golden parity (`ARC-01`). **All newly created subfolders and files inside existing packages must already use the target capability and domain names defined in Section 2** so physical consolidation in Epic 7 is a mechanical move rather than a second rewrite.
   - **During Epic 7 (`ARC-32`–`ARC-34`):** Physically consolidate the 11 packages into root `src/` and `tests/`, remove legacy package wrappers, and tighten `ARC-03` architecture tests to zero allowlist entries.

---

## 2. Canonical Directory Tree

```text
ngcompass/
├─ src/
│  ├─ index.ts                         # Package root export (".")
│  │
│  ├─ core/                            # Stable domain contracts (ZERO external/framework/IO deps)
│  │  ├─ index.ts                      # Public module entry point
│  │  ├─ diagnostics/                  # Diagnostic, SourceLocation, Fix, fingerprint, severity
│  │  ├─ capabilities/                 # CapabilityToken<T>, defineCapability, requirement specs
│  │  ├─ rules/                        # RuleDefinition, RuleMetadata, RuleContext, RuleRegistry contract
│  │  ├─ frameworks/                   # FrameworkAdapter, FrameworkDetection, Workspace contracts
│  │  ├─ artifacts/                    # AnalysisArtifactStore, Artifact<T>, ArtifactProvider contracts
│  │  ├─ ports/                        # FileSystemPort, CachePort, WorkerPort, GitPort, LoggerPort, ClockPort
│  │  └─ errors/                       # Typed domain, configuration, rule, and internal error hierarchy
│  │
│  ├─ analysis/                        # Framework-neutral kernel (imports ONLY core)
│  │  ├─ index.ts                      # Public module entry point
│  │  ├─ coordinator/                  # Thin AnalysisCoordinator (≤150 lines)
│  │  ├─ planning/                     # Capability planner, incremental plan builder, file scope
│  │  ├─ strategies/                   # InProcessSyntax, WorkerSyntax, TypeAware, ProjectAnalysis, Registry
│  │  ├─ policies/                     # Timeout, Retry, Memory, FailureIsolation, Progress policies
│  │  ├─ artifacts/                    # Artifact store runtime, dependency tracking, invalidation, metrics
│  │  ├─ execution/                    # RuleRegistry impl, RuleExecutor, batch/worker protocol
│  │  ├─ workspace/                    # File discovery & ignore matching (via FileSystemPort)
│  │  └─ aggregation/                  # Normalization, deduplication, deterministic sorting
│  │
│  ├─ languages/                       # Framework-neutral language parsers & artifacts (imports core)
│  │  ├─ index.ts                      # Public module entry point
│  │  ├─ typescript/                   # TS/JS parser provider, Program/TypeChecker wrappers, AST helpers
│  │  └─ styles/                       # CSS/SCSS/LESS parser provider & style artifacts
│  │
│  ├─ frameworks/                      # First-party framework adapters (imports core, languages)
│  │  └─ angular/
│  │     ├─ index.ts                   # Exports angularAdapter: FrameworkAdapter<AngularProject>
│  │     ├─ detection/                 # angular.json, workspace, Angular version detection
│  │     ├─ project/                   # AngularProject model, component/directive/module graph
│  │     ├─ template/                  # @angular/compiler template AST & binding providers
│  │     ├─ semantics/                 # Angular type index, template type-checking, symbol helpers
│  │     └─ capabilities/              # angular.* CapabilityTokens & ArtifactProviders
│  │
│  ├─ rules/                           # Built-in rules (imports core, languages, frameworks/angular)
│  │  ├─ index.ts                      # Public API ("./rules")
│  │  ├─ presets/                      # Recommended, strict, modern, performance, ssr presets
│  │  ├─ shared/                       # Genuinely framework-neutral rules
│  │  │  ├─ correctness/
│  │  │  └─ security/
│  │  └─ angular/                      # Angular-specific rules grouped by domain
│  │     ├─ correctness/               # Each rule: <rule-id>/{index.ts, rule.ts, options.ts?}
│  │     ├─ reactivity/                # RxJS & Signals rules
│  │     ├─ performance/
│  │     ├─ template/
│  │     ├─ security/
│  │     ├─ ssr/
│  │     ├─ modernization/             # standalone, control-flow, signals, inject()
│  │     ├─ accessibility/
│  │     ├─ architecture/
│  │     └─ testing/
│  │
│  ├─ infrastructure/                  # Concrete port adapters (imports core, analysis ports)
│  │  ├─ index.ts                      # Public module entry point
│  │  ├─ fs/                           # Node FileSystemPort adapter
│  │  ├─ cache/                        # MemoryCache & DiskCache (CachePort) + serialization
│  │  ├─ workers/                      # Node worker_threads / child_process WorkerPort & WorkerPool
│  │  ├─ git/                          # GitPort implementation (--changed / --since)
│  │  └─ logging/                      # Structured stderr logger & progress publisher
│  │
│  ├─ reporters/                       # Output formatters (imports core only; NO fs/cache imports)
│  │  ├─ index.ts                      # Public API ("./reporters")
│  │  ├─ console/
│  │  ├─ json/
│  │  ├─ sarif/
│  │  ├─ html/                         # Split into template, styles, serializer, reporter (≤300 LOC each)
│  │  ├─ markdown/                     # Post-core (ARC-36)
│  │  ├─ diagram/                      # Unit/graph/complexity visualizers
│  │  └─ formatting/                   # Code frames, tables, summary helpers (source via port/map)
│  │
│  ├─ integrations/                    # External tool providers (imports core)
│  │  ├─ index.ts                      # Public module entry point
│  │  ├─ angular-eslint/               # Post-core (ARC-41)
│  │  ├─ oxlint/                       # Post-core (ARC-41)
│  │  └─ migrations/                   # Angular schematic / migration metadata (ARC-39)
│  │
│  ├─ application/                     # Product use cases & Node API (imports all above except cli)
│  │  ├─ index.ts                      # Public module entry point
│  │  ├─ node-api.ts                   # Public programmatic API ("./node")
│  │  ├─ composition/                  # createNgCompass() composition root
│  │  ├─ configuration/                # Config loading, schema validation, resolution, defaults
│  │  ├─ baseline/                     # Baseline I/O, matching, post-cache applyBaseline()
│  │  └─ use-cases/                    # analyze, baseline, cache, circular, complexity, graph, rules, init
│  │
│  ├─ cli/                             # Thin CLI adapter (imports application, core, reporters, infrastructure)
│  │  ├─ bin.ts                        # #!/usr/bin/env node entry point
│  │  ├─ index.ts                      # Program setup, global flags, exit code mapping
│  │  └─ commands/                     # 10 thin command handlers delegating to application/use-cases
│  │
│  └─ testing/                         # Public testing utilities ("./testing")
│     ├─ index.ts                      # Public API ("./testing")
│     ├─ rule-harness.ts               # Deterministic rule test runner
│     ├─ fake-framework.ts             # Fake FrameworkAdapter for kernel tests
│     └─ memory-ports.ts               # In-memory FileSystem, Cache, Worker, and Git ports
│
├─ tests/                              # Mirrors GUIDELINES.md §10 test classes (strictly outside src/)
│  ├─ unit/                            # Unit tests mirroring src/ modules & rules (e.g. unit/rules/angular/...)
│  ├─ integration/                     # Multi-module wiring, Angular parsing, cache invalidation
│  ├─ contract/                        # ARC-01 golden CLI, JSON, SARIF, HTML, rule catalog tests
│  ├─ regression/                      # Bug & invariant tests (e.g. baseline-cache invariant)
│  ├─ architecture/                    # ARC-03 dependency-cycle, forbidden-import & 300-line gates
│  ├─ performance/                     # ARC-02 cold, warm, incremental, type-aware & memory benchmarks
│  └─ fixtures/                        # Characterization projects & rule valid/invalid fixtures
│     ├─ characterization/             # Golden test workspaces (clean-app, standalone-app, ngmodule-app, ...)
│     └─ rules/                        # Per-rule valid/invalid fixtures mirroring src/rules/
│
├─ crates/                             # Future / optional — do NOT create until Rust backend is benchmark-justified
├─ docs/                               # Architecture, initiatives, ADRs, generated rule docs
├─ scripts/                            # Build, smoke-test, release validation scripts
├─ package.json                        # Single published "ngcompass" package + subpath exports
├─ tsconfig.json                       # Single root TS config (strict, path aliases for boundaries)
├─ tsup.config.ts                      # Unified build (CLI bin, subpath exports, worker entries)
└─ vitest.config.ts                    # Unified test config
```

---

## 3. Module Responsibilities & Public Entry Points

Every top-level folder under `src/` is an **internal module** with one explicit `index.ts` entry point. Cross-module imports **must** target another module's `index.ts` (never deep internal paths such as `../core/diagnostics/internal/...`).

| Module | Purpose & Architectural Role | Public Package Subpath |
| --- | --- | --- |
| `src/core` | Pure leaf domain contracts: diagnostics, capability tokens, rule contracts, framework adapter contracts, artifact store interfaces, infrastructure ports, and typed errors. Zero Node I/O, zero `@angular/*`, zero internal dependencies. | Re-exported selectively via `.` |
| `src/analysis` | Framework-neutral analysis kernel: `AnalysisCoordinator`, capability planner, execution strategies, execution policies (timeout/retry/memory/isolation), artifact store runtime, registry/executor implementations, workspace scanning (through `FileSystemPort`), and deterministic diagnostic aggregation. | Private internal module |
| `src/languages` | Framework-neutral language parsing and AST artifacts (TypeScript/JavaScript programs, TypeChecker wrappers, CSS/SCSS/LESS parsers) shared across frameworks. | Private internal module |
| `src/frameworks/angular` | First-party Angular framework adapter: Angular workspace & version detection, `AngularProject` model, `@angular/compiler` template AST, Angular semantic/type index, and namespaced `angular.*` capabilities/providers. | Private internal module |
| `src/rules` | Built-in `RuleDefinition` catalog split by semantic ownership (`shared/` vs `angular/`) plus presets. Rules declare minimal capabilities, contain no I/O or global state, and have one folder per rule (`index.ts`, `rule.ts`, optional `options.ts`). | `./rules` |
| `src/infrastructure` | Concrete adapters implementing `core/ports`: Node filesystem, memory/disk cache drivers, worker threads / child process pool, Git CLI provider, and structured `stderr` logging. | Private internal module |
| `src/reporters` | Pure output formatters (Console, JSON, SARIF, HTML, Markdown, unit/graph diagrams) consuming only `core` diagnostic/result contracts and supplied source snippets (never direct `node:fs` or cache drivers). | `./reporters` |
| `src/integrations` | Optional external analyzer providers (Oxlint, Angular ESLint) and Angular schematic/migration metadata adapters normalizing results into `core` `Diagnostic` contracts. | Private internal module |
| `src/application` | Product use cases (`analyze`, `baseline`, `cache`, `circular`, `complexity`, `graph`, `init`, `rules`, `visualize`), configuration loading/validation, post-cache baseline application, explicit `createNgCompass()` composition root, and public Node API. | `./node` (via `node-api.ts`) |
| `src/cli` | Thin CLI adapter: argument parsing, flag normalization, invoking `application/use-cases`, writing machine output to `stdout` and progress/errors to `stderr`, and mapping exit codes. | `bin.ngcompass` (`bin.ts`) |
| `src/testing` | Deterministic testing utilities: rule test harness, fake `FrameworkAdapter`, and in-memory infrastructure ports for both internal tests and third-party rule authors. | `./testing` |

### Self-Contained Rule Module Layout

Production code for each built-in rule lives under `src/rules/<shared|angular>/<domain>/<rule-id>/`:

```text
src/rules/angular/reactivity/rxjs-no-nested-subscribe/
├─ index.ts        # Public export of the RuleDefinition
├─ rule.ts         # Self-contained RuleDefinition (meta, requirements, create) (≤300 LOC)
└─ options.ts      # Optional: options types & schema validator when rule has options
```

Its corresponding unit tests and fixtures live strictly under `tests/`:

```text
tests/unit/rules/angular/reactivity/rxjs-no-nested-subscribe.spec.ts
tests/fixtures/rules/angular/reactivity/rxjs-no-nested-subscribe/
├─ valid/
└─ invalid/
```

---

## 4. Allowed Dependency Matrix

All dependencies flow strictly one-way toward `core`. Cycles and deep cross-module imports are forbidden.

```text
cli ──▶ application ──▶ analysis ──▶ core
             │               ▲
             ├──▶ frameworks/angular ──▶ languages ──▶ core
             ├──▶ rules ──▶ (core, languages, frameworks/angular)
             ├──▶ infrastructure ──▶ (core, analysis ports)
             ├──▶ reporters ──▶ core
             └──▶ integrations ──▶ core
```

| Source Module | Allowed Internal Imports (Public `index.ts` Only) | Explicitly Forbidden Imports |
| --- | --- | --- |
| `core` | *(none — pure leaf)* | Any other `src/*`, `node:fs`, `@angular/*`, TS compiler host |
| `analysis` | `core` | `rules`, `frameworks/*`, `reporters`, `cli`, `infrastructure`, `application`, `@angular/*`, `node:fs` |
| `languages` | `core` | `frameworks/*`, `rules`, `analysis`, `infrastructure`, `reporters`, `cli`, `application` |
| `frameworks/angular` | `core`, `languages` | `analysis`, `rules`, `infrastructure`, `reporters`, `cli`, `application` |
| `rules` | `core`, `languages`, `frameworks/angular` | `analysis`, `infrastructure`, `reporters`, `cli`, `application`, `node:fs`, `console` |
| `infrastructure` | `core`, `analysis` (port contracts only) | `rules`, `frameworks/*`, `reporters`, `cli`, `application` |
| `reporters` | `core` | `analysis`, `infrastructure`, `rules`, `frameworks/*`, `cli`, `application`, `node:fs` |
| `integrations` | `core` | `analysis`, `cli`, `application` |
| `application` | `core`, `analysis`, `languages`, `frameworks/*`, `rules`, `infrastructure`, `reporters`, `integrations` | `cli` |
| `cli` | `application`, `core`, `reporters`, `infrastructure` | Deep internals of any module; bypassing `application` use cases |
| `testing` | `core`, `analysis`, `languages`, `frameworks/*`, `application` | `cli` |

---

## 5. Mapping From Current 11 `packages/*` to Target `src/*`

During Epics 1–6, each legacy package maps cleanly to its target `src/` home(s). Use this table when deciding where new code belongs today and where it moves in `ARC-33`:

| Current `packages/*` | Target `src/*` Location | Notes for Epics 1–6 |
| --- | --- | --- |
| `packages/common` | `src/core` | Place new contracts (`diagnostics/`, `capabilities/`, `rules/`, `frameworks/`, `artifacts/`, `ports/`, `errors/`) under matching subfolders in `packages/common/src/`. |
| `packages/engine` | `src/analysis` + `src/frameworks/angular` + `src/infrastructure/workers` | Extract Angular project/type logic to Angular adapter (`ARC-08`/`ARC-09`); extract coordinator/strategies/policies into matching subfolder names (`ARC-16`–`ARC-20`); move worker pool/process adapters to infrastructure boundary (`ARC-21`). |
| `packages/planner` | `src/analysis/planning` + `src/frameworks/angular` | Move Angular decorator reference discovery to Angular adapter (`ARC-09`); keep capability/incremental planner framework-neutral. |
| `packages/scanner` | `src/analysis/workspace` | Inject `FileSystemPort` (`ARC-21`); no direct `node:fs` in domain logic. |
| `packages/ast` | `src/languages` + `src/frameworks/angular` | Keep TS/style parsers framework-neutral (`languages/`); move Angular template parsing and Angular AST semantics behind the Angular adapter (`ARC-09`). |
| `packages/cache` | `src/core/ports` + `src/analysis/artifacts` + `src/infrastructure/cache` | Separate cache port (`core`), artifact store orchestration (`analysis/artifacts`), and memory/disk implementations (`infrastructure/cache`) in Epic 5. |
| `packages/rules` | `src/rules` | Move workers and file loader out of `rules` in `ARC-11`; group migrated rules under `shared/<domain>/<rule-id>/` and `angular/<domain>/<rule-id>/` in Epic 6; place tests/fixtures under `tests/`. |
| `packages/reporters` | `src/reporters` | Remove direct `node:fs` and `@ngcompass/cache` coupling (`ARC-21`); split oversized `html-reporter.ts` and `console-reporter.ts` into domain subfolders (`ARC-31`). |
| `packages/baseline` | `src/application/baseline` | Keep `applyBaseline()` strictly post-cache. |
| `packages/config` | `src/application/configuration` | Remove generic `utils/` grab-bag; keep schema validation at boundary. |
| `packages/cli` | `src/cli` + `src/application/composition` + `src/application/use-cases` | Extract explicit composition root (`ARC-10`) and use-case orchestration (`ARC-31`) so `cli/commands/` stays thin. |

---

## 6. How Ticket Compliance Is Guaranteed

Following this folder structure is enforced through **four interlocking gates**, not just documentation:

1. **Automated Architecture & Structure CI Gate (`ARC-03`, tightened in `ARC-33`):**
   - `tests/architecture/` scans handwritten production `.ts` files on every `pnpm test` run.
   - Blocks any new file exceeding 300 physical lines (`GUIDELINES.md` §3.1) and prevents existing manifest files from growing.
   - Enforces the Allowed Dependency Matrix (Section 4), forbids circular dependencies, and (starting in `ARC-33`) forbids cross-module deep imports across `src/*`.
   - Blocks introducing new `utils.ts`, `helpers.ts`, `common.ts`, or `manager.ts` catch-all modules.
2. **Pre-Implementation Context Loading (`.agents/skills/redesign-ticket-workflow/SKILL.md`):**
   - Every ARC ticket starts by reading this specification alongside `GUIDELINES.md` and `audit.md` before creating or moving any file.
3. **Boundary & Rule Playbooks (`.agents/skills/boundary-and-di-refactoring/SKILL.md`, `rule-migration-and-authoring/SKILL.md`):**
   - Explicitly prescribe the target subfolder names, `src/` vs `tests/` separation, and `core`/`analysis`/`infrastructure`/`frameworks/angular` dependency boundaries.
4. **Pre-Commit PR Quality Gate (`.agents/skills/pr-quality-gate/SKILL.md`):**
   - Every ticket PR audits `git diff --stat` against Section 2 (file placement & naming), Section 3 (public entry points & `tests/` separation), and Section 4 (dependency matrix) before commit.
