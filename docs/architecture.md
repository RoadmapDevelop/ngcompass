# ngcompass Architecture

> Version: v0.2.6-beta

## 1. Purpose and Scope

ngcompass is a static analysis platform for Angular projects. It analyzes TypeScript classes, Angular templates, stylesheets, RxJS usage, Signals patterns, SSR safety, security risks, and project-level architectural relationships. The product is implemented as a unified single-package TypeScript modular monolith (`ngcompass`) with Clean/Hexagonal boundaries, an explicit composition root, a framework-neutral analysis kernel, a first-party Angular framework adapter, durable incremental caching, and multiple reporters.

This document describes the architecture from process startup to final report emission. It is intended for maintainers, contributors, and technical reviewers who need to understand how data flows through the tool, how module boundaries are enforced, and where each subsystem is responsible for correctness, performance, and extensibility.

## 2. Architectural Principles

ngcompass follows these core design principles:

- **Modular monolith with enforced boundaries:** one publishable package (`ngcompass`) organized into 11 top-level `src/` modules with one-way dependencies toward `core` and zero circular dependencies.
- **Explicit composition root, zero global state:** all concrete adapters, registries, caches, reporters, and worker paths are assembled in `createNgCompass()` (`src/application/composition/create-ngcompass.ts`) and injected downward. There are no global rule registries or module-level mutable singletons.
- **Framework-neutral kernel with typed capabilities:** `core`, `languages`, and `analysis` know nothing about Angular. Framework semantics are supplied by `FrameworkAdapter` implementations (`src/frameworks/angular`) through typed `CapabilityToken` contracts.
- **Task-centric incremental execution:** each rule invocation against a file is represented as a content-addressed `Task`. File discovery, plan generation, per-task results, and full analysis results are cached independently.
- **Single-pass analysis:** rules declare stream types and typed capabilities via `defineRule(...)`, sharing parsed ASTs, template ASTs, and single-pass traversals rather than owning traversal loops.
- **Reporter and I/O isolation:** `core`, `languages`, `analysis`, `rules`, `reporters`, `integrations`, `frameworks/angular`, and `testing` are forbidden from importing Node filesystem modules; `rules` is also forbidden from calling `console.*`.

## 3. Single-Package Modular Monolith Layout

### 3.1 Repository Layout

```text
ngcompass/
├── src/
│   ├── core/                # Domain contracts, diagnostics, ports, capability tokens, defineRule
│   ├── languages/           # Oxc TS/JS parser, CSS parser, node streams, iterative AST walker
│   ├── frameworks/
│   │   └── angular/         # First-party Angular FrameworkAdapter, template AST, semantics, project context
│   ├── infrastructure/      # Node FS port, Git discovery, xxhash hashing, cache drivers/services, worker infra
│   ├── analysis/            # Scanner/workspace, planner, single-pass engine, strategies, complexity, graphs
│   ├── rules/               # 47 built-in RuleDefinitions (angular/ & shared/), catalog, RuleRegistry, 8 presets
│   ├── reporters/           # Console, JSON, SARIF, HTML/UI, baseline, config, cache, rules reporters
│   ├── integrations/        # External integration adapters (contracts on core)
│   ├── application/         # Composition root, config loading/validation, baseline, use-cases, workers, Node API
│   ├── cli/                 # Binary entry (bin.ts), Commander setup, 10 CLI commands
│   └── testing/             # In-memory ports, fake framework adapter, rule test harness
├── tests/
│   ├── architecture/        # Boundary matrix, structure rules, function anatomy, fake-framework kernel tests
│   ├── contract/            # CLI, JSON, SARIF, and public API contract tests
│   ├── fixtures/            # Shared test fixtures and sample Angular workspaces
│   ├── integration/         # End-to-end command and pipeline integration tests
│   ├── performance/         # Performance and memory benchmark harness
│   ├── regression/          # Golden parity and bug-regression suites
│   └── unit/                # Fast isolated unit tests per module
├── schematics/              # Angular `ng add` schematics
├── tsup.config.ts           # Multi-entrypoint ESM/CJS/CLI/worker bundle config
└── package.json             # Single-package exports and scripts
```

### 3.2 Module Responsibilities

| Module               | Primary Responsibility                                                                       | Key Artifacts                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `core`               | Framework-neutral domain contracts, diagnostics, ports, capability tokens, `defineRule`      | `RuleDefinition`, `CapabilityToken`, `FrameworkAdapter`, `FileSystemPort`, `CachePort` |
| `languages`          | Syntax parsing, AST visitors, and stream adapters                                            | Oxc TypeScript parser, LightningCSS/style parser, node streams, DFS walker    |
| `frameworks/angular` | First-party Angular framework adapter, template parser, semantic & project-context providers | `createAngularAdapter`, `ANGULAR_CAPABILITIES`, `buildProjectContext`, `createAngularTypeIndex` |
| `infrastructure`     | Concrete Node I/O adapters, durable/memory caches, Git discovery, hashing, worker transport  | `CacheContext`, `createRuntimeCache`, `createNodeFileSystemPort`, `xxhash`    |
| `analysis`           | Workspace scanning, task planning, single-pass engine, complexity, import/unit graphs        | `buildExecutionPlan`, `runAnalysis`, `SinglePassEngine`, `computeProjectComplexity` |
| `rules`              | Self-contained built-in rules, declarative catalog, `RuleRegistry`, presets, rule resolution | `builtinRules` (47), `RuleRegistry`, `resolveRules`, 8 built-in presets       |
| `reporters`          | Pure presentation of analysis results, summaries, config health, cache, rules, and baselines | `ConsoleReporter`, `JsonReporter`, `SarifReporter`, `HtmlReporter`, `CompoundReporter` |
| `integrations`       | Integration seams consuming core contracts                                                   | `src/integrations/index.ts`                                                   |
| `application`        | Explicit composition root, config/plugin loading, baseline subsystem, use-cases, workers     | `createNgCompass`, `resolveConfig`, `applyBaseline`, `node-api.ts`, workers   |
| `cli`                | CLI entry point, process lifecycle, Commander command wiring                                 | `src/cli/bin.ts`, `src/cli/index.ts`, 10 command modules                      |
| `testing`            | Test doubles, in-memory ports, fake framework adapter, rule harness                          | `createMemoryFileSystemPort`, `createFakeFrameworkAdapter`, `rule-harness.ts` |

### 3.3 Public Package Subpath Exports

`package.json` exposes the single package through explicit subpath exports:

| Export Path      | Source Entrypoint             | Outputs                                             |
| ---------------- | ----------------------------- | --------------------------------------------------- |
| `.`              | `src/index.ts`                | `dist/index.js`, `dist/index.cjs`, `dist/index.d.ts` |
| `./node`         | `src/application/node-api.ts` | `dist/node.js`, `dist/node.cjs`, `dist/node.d.ts`   |
| `./rules`        | `src/rules/index.ts`          | `dist/rules.js`, `dist/rules.cjs`, `dist/rules.d.ts` |
| `./reporters`    | `src/reporters/index.ts`      | `dist/reporters.js`, `dist/reporters.cjs`, `dist/reporters.d.ts` |
| `./testing`      | `src/testing/index.ts`        | `dist/testing.js`, `dist/testing.cjs`, `dist/testing.d.ts` |
| `./package.json` | `package.json`                | Package metadata                                    |
| `./schematics/*` | `schematics/*`                | Angular `ng add` schematics                         |

The CLI binary is exposed via `"bin": { "ngcompass": "./dist/cli.js" }`.

### 3.4 Allowed Dependency Matrix

Module dependencies are strictly one-way and enforced automatically by `tests/architecture/boundary-matrix.ts` and `tests/architecture/dependency-rules.spec.ts`:

```mermaid
flowchart TB
    CLI["cli"]
    APP["application"]
    RULES["rules"]
    ANALYSIS["analysis"]
    INFRA["infrastructure"]
    ANGULAR["frameworks/angular"]
    LANG["languages"]
    REPORTERS["reporters"]
    INTEGRATIONS["integrations"]
    CORE["core"]

    CLI --> APP
    CLI --> REPORTERS
    CLI --> INFRA
    CLI --> CORE

    APP --> ANALYSIS
    APP --> RULES
    APP --> INFRA
    APP --> REPORTERS
    APP --> INTEGRATIONS
    APP --> ANGULAR
    APP --> LANG
    APP --> CORE

    RULES --> ANGULAR
    RULES --> LANG
    RULES --> CORE

    INFRA --> ANALYSIS
    INFRA --> CORE

    ANALYSIS --> LANG
    ANALYSIS --> CORE

    ANGULAR --> LANG
    ANGULAR --> CORE

    LANG --> CORE
    REPORTERS --> CORE
    INTEGRATIONS --> CORE
```

| Source Module        | Allowed Internal Module Imports                                                               | `node:fs` / `fs` | `@angular/*` | `console.*` |
| -------------------- | --------------------------------------------------------------------------------------------- | ---------------- | ------------ | ----------- |
| `core`               | *(none)*                                                                                      | Forbidden        | Forbidden    | Allowed     |
| `languages`          | `core`                                                                                        | Forbidden        | Forbidden    | Allowed     |
| `frameworks/angular` | `core`, `languages`                                                                           | Forbidden        | Allowed      | Allowed     |
| `analysis`           | `core`, `languages`                                                                           | Forbidden        | Forbidden    | Allowed     |
| `rules`              | `core`, `languages`, `frameworks/angular`                                                     | Forbidden        | Allowed      | **Forbidden** |
| `infrastructure`     | `core`, `analysis`                                                                            | Allowed          | Forbidden    | Allowed     |
| `reporters`          | `core`                                                                                        | Forbidden        | Forbidden    | Allowed     |
| `integrations`       | `core`                                                                                        | Forbidden        | Forbidden    | Allowed     |
| `application`        | `core`, `analysis`, `languages`, `frameworks/angular`, `rules`, `infrastructure`, `reporters`, `integrations` | Allowed | Allowed | Allowed |
| `cli`                | `application`, `core`, `reporters`, `infrastructure`                                          | Allowed          | Forbidden    | Allowed     |
| `testing`            | `core`, `analysis`, `languages`, `frameworks/angular`, `application`                          | Forbidden        | Allowed      | Allowed     |
| `root` (`src/index.ts`) | All 11 modules                                                                             | Forbidden        | Forbidden    | Allowed     |

In addition, any import specifier starting with `@ngcompass/` is unconditionally forbidden across all modules.

## 4. Composition Root & Application Wiring

`createNgCompass(options)` in `src/application/composition/create-ngcompass.ts` is the single wiring point for both the CLI and programmatic consumers:

- Instantiates default framework adapters (`[createAngularAdapter(angularRules)]`) and builds a `CapabilityRegistry` from `CORE_CAPABILITIES` plus each adapter's capabilities.
- Creates an isolated `RuleRegistry` instance (never a module-level global singleton) and registers built-in rules on `app.initializeRules()`.
- Creates or accepts an injected `CacheContext`, `FileSystemPort` (defaulting to `createNodeFileSystemPort()`), persistent artifact `CachePort`, and `ReporterFactory`.
- Resolves built worker script paths (`dist/execution-worker.js` and `dist/type-aware-worker.js`) for syntax-parallel and isolated type-aware execution.
- Exposes `app.dispose()` to flush buffered cache writes cleanly on shutdown.

## 5. End-to-End Analysis Lifecycle

The `analyze` command is the primary workflow. It starts in `src/cli/commands/analyze.ts` and `src/cli/commands/analyze-action.ts`, delegating through `application`, `infrastructure`, `rules`, `analysis`, and `reporters` in a strict sequence:

```mermaid
sequenceDiagram
    autonumber
    participant User
    participant CLI as CLI (analyze)
    participant Config as Configuration (application)
    participant Cache as Runtime Cache (infrastructure)
    participant Scanner as Workspace Scanner (analysis)
    participant Rules as Rule Resolver (rules)
    participant Planner as Planner (analysis)
    participant Engine as Engine (analysis)
    participant Baseline as Baseline (application)
    participant Reporter as Reporter (reporters)

    User->>CLI: ngcompass analyze
    CLI->>Config: resolveConfig(cwd, profile, registry)
    Config->>Cache: read cached validation if key matches
    Config-->>CLI: NormalizedAnalyzerConfig
    CLI->>Cache: createRuntimeCache(config, cwd)
    CLI->>Scanner: scan(include, exclude, tsconfig, cache)
    Scanner-->>CLI: Discovered files
    CLI->>Rules: resolveRules(config, registry)
    Rules-->>CLI: Enabled resolved rules
    CLI->>Planner: buildExecutionPlan(files, rules, cache)
    Planner->>Cache: load full analysis or plan cache
    Planner->>Cache: filter per-task result cache
    Planner-->>CLI: ExecutionPlanOutput
    CLI->>Engine: runAnalysis(plan, cache, parser options)
    Engine->>Cache: retrieve skipped results
    Engine->>Cache: persist global analysis result
    Engine-->>CLI: AnalysisResult
    CLI->>Baseline: applyBaseline(results, scope) when enabled
    Baseline-->>CLI: Filtered results, suppressed and stale counts
    CLI->>Reporter: summary, parseErrors, report
    CLI->>Cache: save per-task results and flush
    Reporter-->>User: Console, JSON, HTML/UI, or SARIF output
```

The lifecycle stages are:

1. Load configuration and plugins into the application's `RuleRegistry`.
2. Discover workspace files.
3. Resolve enabled rules from presets and local overrides.
4. Build a content-addressed execution plan.
5. Execute pending tasks (syntax workers + sliced type-aware child) and merge cached results.
6. Persist raw per-task and full-analysis caches.
7. Apply the baseline filter when enabled and recompute statistics.
8. Emit reports.
9. Decide the process exit code from the configured failure policy.

### 5.1 Baseline Filtering

A baseline records how many violations existed for each `(file, rule)` pair when a team adopted ngcompass, so `analyze` reports only violations introduced since. Implemented in `src/application/baseline/` (with CLI wiring in `src/cli/commands/baseline.ts` and output formatting in `src/reporters/reporters/baseline.ts`), it operates as a **post-analysis filter on results** between the engine and the reporters:

```text
runAnalysis -> applyBaseline -> recalculateStats -> reporters -> exit policy
```

Three invariants follow from this placement:

- **A baseline never enters a cache key.** Task IDs are content-addressed from file hashes plus rule options. Editing the baseline never invalidates the result cache or requires a cache schema bump.
- **Filtered results never reach a cache write.** Full analysis and per-task results are persisted before baseline filtering so suppressed debt is never baked into the cache.
- **Stats are recomputed, never hand-adjusted.** `calculateStats` is re-run over the filtered results before evaluating `shouldFailAnalysis` and `maxWarnings`.

The filter is scoped by `BaselineScope` — the files and rules the run actually covered, derived from `plan.tasks` and `plan.skippedTasks` (falling back to scanned files × enabled rules on a full-analysis cache hit). Writes go through `ngcompass baseline` (`create`, `update`, `prune`, `show`), which always bypasses the result cache for write commands so a baseline is never written from partially restored cached results.

## 6. CLI Startup and Command Reference

The binary entry point is `src/cli/bin.ts`, which invokes `run()` in `src/cli/index.ts`:

1. Optionally respawns with `--expose-gc` (`src/cli/gc-respawn.ts`) so the type-aware slice loop can release heaps deterministically.
2. Creates the Commander program (`ngcompass`) with `-V, --version`, `--debug`, and a `preAction` hook (debug logging + run banner suppression for stdout/machine formats).
3. Constructs the application via `createNgCompass(compositionOptions)`.
4. Registers signal and fatal-error handlers (`SIGINT`, `SIGTERM`, `uncaughtException`, `unhandledRejection`) with bounded cache flush on shutdown.
5. Calls `app.initializeRules()` to populate the injected `RuleRegistry` with all built-in rules.
6. Registers all 10 CLI commands via `registerCommands(program, app)` (`src/cli/commands/index.ts`).
7. Parses `process.argv`, disposes the application (`await app.dispose()`), and exits.

### 6.1 Command Overview

ngcompass exposes **10 CLI commands** under `src/cli/commands/`:

| Command      | Module File                      | Purpose                                                                     |
| ------------ | -------------------------------- | --------------------------------------------------------------------------- |
| `init`       | `src/cli/commands/init.ts`       | Create a starter ngcompass configuration in the current project             |
| `analyze`    | `src/cli/commands/analyze.ts`    | Run static analysis and report rule violations and architecture risks       |
| `config`     | `src/cli/commands/config.ts`     | Inspect and validate ngcompass configuration (`config health`)              |
| `cache`      | `src/cli/commands/cache.ts`      | Inspect and manage analysis cache data (`clear`, `info`, `path`)            |
| `baseline`   | `src/cli/commands/baseline.ts`   | Record and manage baseline debt (`create`, `update`, `prune`, `show`)       |
| `rules`      | `src/cli/commands/rules.ts`      | Browse available rules or inspect a specific rule (`rules [ruleName]`)      |
| `circular`   | `src/cli/commands/circular.ts`   | Detect circular dependencies in the project import graph                    |
| `graph`      | `src/cli/commands/graph.ts`      | Export the project dependency graph as JSON                                 |
| `complexity` | `src/cli/commands/complexity.ts` | Report cyclomatic and cognitive complexity per function, grouped by file    |
| `visualize`  | `src/cli/commands/visualize.ts`  | Visualize one file as a unit: template, styles, spec, and dependencies      |

### 6.2 Command Flag Reference

**`analyze`** — run static analysis.

| Flag                   | Description                                                                    |
| ---------------------- | ------------------------------------------------------------------------------ |
| `-p, --profile <name>` | Configuration profile to run                                                   |
| `--force`              | Ignore cached results and re-run all checks                                    |
| `--format <fmt>`       | Reporter format: `console` \| `json` \| `sarif` \| `html` \| `ui`              |
| `--compact`            | Use compact, ESLint-style output (console format only)                         |
| `-q, --quiet`          | Show summary counts only, suppress violation details                           |
| `--no-recommendation`  | Suppress fix recommendations from output                                       |
| `--output <path>`      | Output path for HTML/UI reports (default: `ngcompass-report.html`)             |
| `--rule <id>`          | Run only one rule — useful for debugging or focused checks                     |
| `--baseline [path]`    | Hide violations recorded in a baseline file and report only new ones           |
| `--no-baseline`        | Ignore the configured baseline for this run                                    |
| `--max-workers <n>`    | Cap the number of worker threads (lower = less memory, e.g. `--max-workers 2`) |
| `--skip-type-check`    | Skip rules that require the TypeScript type checker (fastest, lowest memory)   |

**`init`** — create a starter configuration.

| Flag           | Description                                                                          |
| -------------- | ------------------------------------------------------------------------------------ |
| `-f, --force`  | Overwrite an existing configuration file                                             |
| `--cwd <path>` | Project directory where the configuration will be created (default: `process.cwd()`) |

**`config health`** — run semantic validation checks for the active configuration.

| Flag                   | Description                       |
| ---------------------- | --------------------------------- |
| `-p, --profile <name>` | Configuration profile to validate |

**`cache clear`** — clear cached data (`cache info` and `cache path` also accept `-p, --profile <name>`).

| Flag                   | Description                                                                   |
| ---------------------- | ----------------------------------------------------------------------------- |
| `-p, --profile <name>` | Configuration profile used to resolve cache settings                          |
| `--type <type>`        | Cache type to clear: `ast` \| `config` \| `results` \| `all` (default: `all`) |

**`baseline`** — manage gradual adoption baselines.

| Subcommand        | Flags                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `baseline create` | `-p, --profile`, `--path`, `--max-workers`, `--skip-type-check`, `--debug`, `--rule`, `--force` |
| `baseline update` | `-p, --profile`, `--path`, `--max-workers`, `--skip-type-check`, `--debug`, `--rule`          |
| `baseline prune`  | `-p, --profile`, `--path`, `--max-workers`, `--skip-type-check`, `--debug`                    |
| `baseline show`   | `-p, --profile`, `--path`, `--top <n>` (default: `3`)                                         |

**`rules [ruleName]`** — browse or inspect rules.

| Flag              | Description                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `--preset <name>` | Filter by preset: `recommended` \| `strict` \| `performance` \| `reactivity` \| `security` \| `ssr` \| `zoneless` \| `all` |

**`circular`** — detect circular dependencies in the Oxc-built import graph (exits non-zero when cycles are found).

| Flag                   | Description                                                                 |
| ---------------------- | --------------------------------------------------------------------------- |
| `-p, --profile <name>` | Configuration profile to run                                                |
| `--force`              | Ignore cached results and re-run all checks                                 |
| `--format <fmt>`       | Reporter format: `console` \| `json`                                        |
| `--focus <file>`       | Scope to a file and its import neighborhood                                 |
| `--depth <n>`          | Neighborhood radius in import hops for `--focus`                            |
| `--output <path>`      | Write the report/export to a file instead of stdout                         |

**`graph`** — export the project dependency graph as JSON.

| Flag                   | Description                                                                 |
| ---------------------- | --------------------------------------------------------------------------- |
| `-p, --profile <name>` | Configuration profile to run                                                |
| `--force`              | Ignore cached results and re-run all checks                                 |
| `--focus <file>`       | Scope the graph to a file and its neighborhood                              |
| `--depth <n>`          | Neighborhood radius in import hops for `--focus` (default: `2`)             |
| `--output <path>`      | Output path for the JSON file (default: `ngcompass-graph.json`)             |
| `--stdout`             | Write JSON to stdout instead of a file                                      |

**`complexity`** — report cyclomatic and cognitive complexity per function, grouped by file.

| Flag                   | Description                                                                |
| ---------------------- | -------------------------------------------------------------------------- |
| `-p, --profile <name>` | Configuration profile to run                                               |
| `--force`              | Ignore cached results and re-run all checks                                |
| `--min <n>`            | Only include functions whose worst metric is at least `n` (default: `0`)   |
| `--sort <metric>`      | Ranking metric: `cyclomatic` \| `cognitive` (default: `cognitive`)         |
| `--output <path>`      | Output path for the JSON file (default: `ngcompass-complexity.json`)       |
| `--stdout`             | Write JSON to stdout instead of a file                                     |

**`visualize <file>`** — visualize a single file as a unit (component class, template, styles, spec, and dependencies).

| Flag              | Description                                                                     |
| ----------------- | ------------------------------------------------------------------------------- |
| `--format <fmt>`  | Reporter format: `html` \| `json` \| `console` (default: `html`)                |
| `--output <path>` | Output path (default: `ngcompass-visualize.{html,json}`)                        |
| `--stdout`        | Write JSON to stdout instead of a file                                          |

## 7. Configuration Architecture

Configuration discovery, validation, normalization, and plugin loading live in `src/application/configuration/`. Its public entry point is `resolveConfig`.

### 7.1 Discovery

Configuration discovery uses `lilconfig` and searches for:

- `ngcompass.config.ts`, `ngcompass.config.js`, `ngcompass.config.mjs`, `ngcompass.config.cjs`, `ngcompass.config.json`
- `.ngcompassrc`, `.ngcompassrc.json`
- `package.json`

TypeScript and JavaScript config files are loaded through `jiti`. JSON and extensionless files are parsed as JSON. A SHA-1 content hash is computed for config validation cache keys.

### 7.2 Resolution, Validation, and Plugins

```mermaid
flowchart TD
    Find["findAndLoadConfig(cwd)"]
    Hash["Compute content hash"]
    CacheKey["Build validation cache key<br/>contentHash + profile + toolVersion + schemaVersion"]
    CacheHit{"Config cache hit?"}
    Validate["validateConfiguration(rawConfig, context)"]
    Normalize["Apply defaults, profiles, cache options, workers, output policy"]
    Health["Produce HealthReport"]
    Persist["Cache ConfigValidationResult"]
    Return["Return NormalizedAnalyzerConfig"]

    Find --> Hash --> CacheKey --> CacheHit
    CacheHit -- yes --> Return
    CacheHit -- no --> Validate --> Normalize --> Health --> Persist --> Return
```

The normalized configuration guarantees stable runtime fields (`cache` as a full object, concrete `maxWorkers`, resolved `outputFormat`, `failOnSeverity`, `maxWarnings`, `baseline`, and `rules`). Default cache storage is `node_modules/.cache/ngcompass` with a 24-hour TTL. When `config.plugins` is present, plugins are loaded into the injected `RuleRegistry` instance created by `createNgCompass()` — keeping external rules indistinguishable from built-in rules without global state.

## 8. Workspace Scanner Architecture

Workspace discovery (`src/analysis/workspace/` backed by `src/infrastructure/git/` and `src/infrastructure/fs/`) converts configuration patterns into an absolute file list. It uses Git file listing (`git ls-files`) for large Git repositories and falls back to `tinyglobby` glob discovery otherwise.

```mermaid
flowchart TD
    Input["ScanOptions<br/>rootDir, include, exclude, ignorePatterns"]
    Normalize["normalizeOptions"]
    Expand["expandPatterns"]
    TsConfig{"parserOptions.project?"}
    TsPatterns["Read tsconfig include/exclude/files"]
    Access["Validate rootDir accessibility"]
    Git{"Is Git repository?"}
    ScanCache{"File-list and stats cache hit?"}
    GitList["executeGitDiscovery"]
    Glob["executeGlob"]
    FilterGlob["filterByGlob"]
    ApplyFilters["applyFilters<br/>gitignore and configured ignores"]
    Stats["calculateStats"]
    Save["Save file-list and stats cache"]
    Output["ScanResult.files"]

    Input --> Normalize --> Expand --> TsConfig
    TsConfig -- yes --> TsPatterns --> Access
    TsConfig -- no --> Access
    Access --> Git --> ScanCache
    ScanCache -- yes --> Output
    ScanCache -- no --> GitList
    Git -- no --> Glob
    GitList --> FilterGlob --> ApplyFilters
    Glob --> ApplyFilters
    ApplyFilters --> Stats --> Save --> Output
```

The file-list cache key incorporates the normalized root directory, expanded include/ignore patterns, Git or directory fingerprint, and scanner cache version, and stores both the file list and scan statistics to avoid re-statting files on warm runs.

## 9. Rule System Architecture

Rules are self-contained, declarative modules authored with `defineRule(...)` (`src/core/rules/rule-definition.ts`). They are passive observers over pre-filtered node streams and typed capabilities — they never own AST traversal, read the filesystem, touch global state, or call `console.*`.

### 9.1 `defineRule(...)` and Typed Capabilities

Each `RuleDefinition<TOptions, TNode>` declares:

- `id` and `meta` (`CoreRuleMetadata`: description, category, defaultSeverity, tags, presets, presetSeverities, analysisKind, recommendation, codeExample, docsUrl).
- `requirements` (`RuleRequirements`):
  - `capabilities`: typed `CapabilityRequirement` entries referencing `CapabilityToken<T>` values.
  - `streamTypes`: single-pass AST/template node stream identifiers observed by the rule.
  - `dependencyType` and optional `filePatterns` / `framework` version constraints.
- `create(context: RuleCreationContext<TOptions>)`: returns a `RuleVisitor<TNode>` (`streamType`, `onNode`, `onFile`, `onComplete`) that reads prepared artifacts via `context.capabilities.get(token)` / `.require(token)` and emits diagnostics via `context.report(...)`.

Core language capability tokens (`src/core/capabilities/core-capabilities.ts`):

- `source.text` (`SOURCE_TEXT_CAPABILITY`) — raw UTF-8 source text and line/column `Locator`
- `typescript.ast` (`TYPESCRIPT_AST_CAPABILITY`) — parsed Oxc `Program` and/or TypeScript `SourceFile`
- `style.ast` (`STYLE_AST_CAPABILITY`) — parsed CSS/SCSS/LESS stylesheet AST

Angular framework capability tokens (`src/frameworks/angular/capabilities/angular-capabilities.ts`):

- `angular.template.ast` (`ANGULAR_TEMPLATE_AST_CAPABILITY`) — parsed Angular HTML template AST
- `angular.type-checker` (`ANGULAR_TYPE_CHECKER_CAPABILITY`) — TypeScript `Program`, memoized `TypeChecker`, and `AngularTypeIndex`
- `angular.project` (`ANGULAR_PROJECT_CAPABILITY`) — Angular project descriptor, `ProjectContext`, and `ComponentCrossRef`
- `angular.component-graph` (`ANGULAR_COMPONENT_GRAPH_CAPABILITY`) — component-to-template/style/spec file cluster map

### 9.2 Declarative Catalog and `RuleRegistry`

- **`src/rules/catalog.ts`** exports `builtinRules` (all **47** built-in rules in canonical catalog order), metadata-derived `RECOMMENDATIONS` and `CODE_EXAMPLES` maps, `registerAllBuiltinRules(registry)`, and `createBuiltinRuleRegistry()`.
- **`RuleRegistry`** (`src/rules/registry/rule-registry.ts`) is an explicit, instantiable registry with **zero global singleton state**. It stores `RuleDefinition` entries, prevents accidental duplicate registration unless explicitly overridden, and exposes lookup and list queries for rule resolution and the `rules` CLI command.

Built-in rules are organized under `src/rules/angular/` (Angular-specific rules grouped by domain: correctness, performance, security, SSR, reactivity, modernization, template, testing) and `src/rules/shared/` (framework-agnostic rules such as `rxjs-no-nested-subscribe` and `spec-no-focused-test`).

### 9.3 Presets and Rule Resolution

All **8 built-in presets** are registered in `src/rules/presets/index.ts`:

| Preset        | Focus                                                                 |
| ------------- | --------------------------------------------------------------------- |
| `recommended` | Balanced defaults for everyday Angular projects                       |
| `strict`      | Stricter enforcement across correctness, reactivity, and modern APIs  |
| `performance` | Change-detection, rendering, and bundle/runtime performance rules     |
| `reactivity`  | RxJS subscription safety and Angular Signals best practices           |
| `security`    | Unsafe bindings, sanitization bypasses, and template security         |
| `ssr`         | Server-side rendering safety and browser-only API guards              |
| `zoneless`    | Readiness for zoneless Angular change detection                       |
| `all`         | Every built-in rule enabled                                           |

`resolveRules(config, registry)` (`src/rules/resolution/`) resolves `extends` chains, merges preset rules, applies local `config.rules` overrides with highest precedence, looks up metadata in the injected `RuleRegistry`, and filters out `off` rules.

## 10. Planner Architecture

The planner (`src/analysis/planning/`) converts discovered files and enabled rules into content-addressed executable tasks.

### 10.1 Plan Build Flow

```mermaid
flowchart TD
    Start["buildExecutionPlan(options)"]
    Hasher["initHasher()"]
    Validate["Validate files and rules"]
    Context["Create TaskBuilderContext"]
    WarmMeta["Warm hash cache from metadata"]
    GlobalHash["calculateGlobalHash(files, rules, version context)"]
    AnalysisCache{"Full analysis cache hit?"}
    PlanCache{"Plan cache hit?"}
    ComponentGraph["Build ComponentDependencyGraph"]
    Preclassify["Preclassify logic files by Angular decorators"]
    BuildTasks["Build tasks per file and rule"]
    SavePlan["Serialize and cache full plan"]
    ResultCache["filterCachedTasks"]
    Indexes["Build file and task indexes"]
    Output["ExecutionPlanOutput"]

    Start --> Hasher --> Validate --> Context --> WarmMeta --> GlobalHash --> AnalysisCache
    AnalysisCache -- yes --> Output
    AnalysisCache -- no --> PlanCache
    PlanCache -- yes --> ResultCache
    PlanCache -- no --> ComponentGraph --> Preclassify --> BuildTasks --> SavePlan --> ResultCache
    ResultCache --> Indexes --> Output
```

Metadata warmup runs before `globalHash` calculation so warm runs can rebuild the project hash from file stats plus persisted content hashes, only re-reading files whose size or mtime changed.

### 10.2 File Classification, Resource Discovery, and Task Identity

Files are classified into `FileType` values (`component`, `directive`, `pipe`, `service`, `module`, `guard`, `logic`, `angular-class`, `spec`, `template`, `style`, `config`, `unknown`), with Level-2 decorator classification upgrading plain logic files to `angular-class` when Angular decorators are present.

A component dependency graph resolves related templates, styles, and spec files in O(1) per cold plan. Each `Task` is assigned a content-addressed `taskId` derived from the rule name, input file content hashes (TypeScript, template, styles, spec), rule options, and cache key version context. Incremental filtering checks `cache.results.hasMany(taskIds)` so the engine receives only pending tasks plus skipped task IDs.

## 11. Engine & Execution Architecture

The analysis engine (`src/analysis/coordinator/`, `src/analysis/execution/`, `src/analysis/strategies/`) executes an `ExecutionPlanOutput` and produces an `AnalysisResult`.

### 11.1 Execution Strategy

Pending tasks are partitioned into two execution lanes:

- **Syntax-only tasks:** do not require `TypeChecker` or `ProjectContext`; dispatched to the syntax worker pool (`dist/execution-worker.js`) when above threshold, or executed locally with `p-limit`.
- **Type-aware / project-context tasks:** require a TypeScript `Program`, `TypeChecker`, or `ProjectContext`; dispatched to an isolated forked child process (`dist/type-aware-worker.js`) that processes files in heap-sized slices.

```mermaid
flowchart TD
    Plan["ExecutionPlanOutput"]
    Precomputed{"precomputedAnalysis valid?"}
    Split["Split tasks"]
    Syntax["Syntax-only tasks"]
    TypeAware["Type-aware / project-context tasks"]
    WorkerDecision{"syntax task count > threshold?"}
    WorkerPool["Syntax worker pool (dist/execution-worker.js)"]
    Local["Local pLimit execution"]
    TypeChunks["Per-slice type-aware child (dist/type-aware-worker.js)"]
    Cached["Retrieve skipped cached results"]
    Merge["Merge executed + cached results"]
    Stats["calculateStats"]
    Persist["Cache full AnalysisResult by globalHash"]
    Result["AnalysisResult"]

    Plan --> Precomputed
    Precomputed -- yes --> Result
    Precomputed -- no --> Split
    Split --> Syntax --> WorkerDecision
    WorkerDecision -- yes --> WorkerPool --> Merge
    WorkerDecision -- no --> Local --> Merge
    Split --> TypeAware --> TypeChunks --> Merge
    Plan --> Cached --> Merge
    Merge --> Stats --> Persist --> Result
```

### 11.2 Type-Aware Slicing and Execution Tuning

Type-aware files are sorted by path and partitioned into heap-sized slices (`planTypeAwareSlices`, sized from the child's `--max-old-space-size`). The child builds one TypeScript `Program` per slice, walks each file sequentially against that slice's `TypeChecker`, streams `file-result` and `file-progress` messages back to the parent, evicts per-file artifacts, and disposes the `Program` before moving to the next slice.

When project-context rules are active on a sliced workload, a single whole-project `ProjectContext` is built once from a lightweight `noResolve`/`noLib` `Program` (holding only string-keyed graphs and maps) and shared across slices.

| Knob                  | Flag / Setting                           | Default     | Effect                                                                                      |
| --------------------- | ---------------------------------------- | ----------- | ------------------------------------------------------------------------------------------- |
| Syntax worker threads | `--max-workers <n>`                      | CPU − 1     | Caps the syntax-only worker pool. Lower values reduce memory for syntax-only execution.     |
| Skip type checking    | `--skip-type-check`                      | off         | Skips every rule requiring the TypeScript checker so no type-aware `Program` is built.      |
| Heap limit            | `NODE_OPTIONS=--max-old-space-size=<mb>` | ~4 GB child | Raises the per-slice file budget so more files fit per slice and fewer slices are built.    |

Priority chain: `explicit CLI flag > config value > engine default`.

### 11.3 Single-Pass Analysis Engine

The single-pass engine (`src/analysis/execution/single-pass-engine.ts`) builds a visitor map from each rule's `streamType` (`AngularClass`, `AnyAngularClass`, `DecoratedProperty`, `TemplateExpression`, `TemplateAttribute`, `TemplateBlock`, `Template`, `CallExpression`, `NewExpression`, etc.) to Oxc AST node types, then performs a single iterative pre-order DFS walk over the `Program` with O(1) `node.type` dispatch. Template streams are dispatched post-walk against the parsed Angular template AST.

## 12. Worker Architecture

Workers are built from two dedicated entrypoints in `src/application/workers/`:

- **`src/application/workers/execution-worker.ts` → `dist/execution-worker.js`**: Node `worker_threads` worker for syntax-only file batches. All tasks for the same file stay in the same bucket to avoid duplicate parsing and keep progress reporting file-oriented. Falls back to local `p-limit` execution if worker resolution fails.
- **`src/application/workers/type-aware-worker.ts` → `dist/type-aware-worker.js`**: Long-lived `child_process.fork` worker for sliced TypeScript `Program` / `TypeChecker` / `ProjectContext` execution. Contains OOM crashes to the child process while preserving already-streamed results. Falls back to in-process execution if the worker script cannot be located.

## 13. AST, Parsing, and Project Context

Parsing and traversal are split cleanly along the framework boundary:

| Artifact         | Module               | Parser / Analyzer                   | Usage                                            |
| ---------------- | -------------------- | ----------------------------------- | ------------------------------------------------ |
| TypeScript/TSX   | `languages`          | `oxc-parser`                        | Fast syntax AST for single-pass rule streams     |
| CSS/SCSS/LESS    | `languages`          | `lightningcss` wrapper              | Style-oriented rules                             |
| AST traversal    | `languages`          | Iterative DFS walker                | Single-pass engine traversal                     |
| Angular HTML     | `frameworks/angular` | `angular-html-parser`               | Template expressions, attributes, control blocks |
| Inline templates | `frameworks/angular` | Template extractor from Oxc program | Maps inline template offsets to TS line/column   |
| Project context  | `frameworks/angular` | `buildProjectContext`               | Forward/reverse import graphs, NgModule/standalone metadata, template-to-component map |

## 14. Cache Architecture

`src/infrastructure/cache/` provides durable disk and in-memory cache services initialized via `createRuntimeCache(config, cwd)`:

| Cache Service  | Key                     | Value                                    | Main Consumer          |
| -------------- | ----------------------- | ---------------------------------------- | ---------------------- |
| Config cache   | Config hash             | `ConfigValidationResult`                 | Config loader          |
| File cache     | Scan key                | Discovered file list and scan statistics | Workspace scanner      |
| Plan cache     | Global hash             | Serialized full execution plan           | Planner                |
| Result cache   | Task ID                 | `RuleResult`                             | Planner and engine     |
| Analysis cache | Global hash             | Full `AnalysisResult`                    | Planner and engine     |
| AST cache      | Content hash            | Parsed AST entry                         | Parser-adjacent flows  |
| Meta cache     | File path/hash metadata | Hash warmup metadata                     | Planner                |
| Source cache   | File content            | In-memory source entries                 | Cache consumers        |

The result cache buffers writes in memory (`setMany`) and drains them in bulk on `flush()`. On warm runs, ngcompass can short-circuit at config validation, file discovery, full analysis cache by `globalHash`, plan cache, or per-task result cache.

## 15. Reporting Architecture

`src/reporters/` is strictly pure (no `node:fs` imports; filesystem writes for HTML/UI reports are injected via `FileSystemPort` from the composition root).

- `getReporter(format, options)` instantiates `ConsoleReporter`, `JsonReporter`, `SarifReporter`, or `HtmlReporter`.
- For non-console formats (`json`, `sarif`, `html`, `ui`), `CompoundReporter` routes progress output to `stderr` and structured payloads to `stdout` or the configured file so machine-readable streams stay uncorrupted.
- Specialized reporters render `config health`, `cache info/clear`, `rules`, and `baseline show` output.
- Final exit status is computed from post-baseline `ResultSummary` counts (`errors > 0`, `failOnSeverity: "warn"` with warnings, `warnings > maxWarnings`, or `baseline.onStale === "error"` with stale entries).

## 16. Error Handling and Resilience

Operational failures flow through typed `Result<T, E>` objects (`src/core/result.ts`) rather than ad-hoc throws:

- Config validation returns a structured `HealthReport`.
- Scanner, planner, engine, and baseline I/O return `Result<T, E>`.
- Corrupted cache entries are treated as recoverable, deleted, and rebuilt.
- Rule execution failures are isolated per rule so one failing rule does not abort the file batch.
- Type-aware child OOM crashes are contained to the child; streamed results are salvaged and unfinished files are reported cleanly.
- Parse errors are collected separately from rule violations and emitted by reporters.

## 17. Build & Bundle Architecture

Bundling is configured in `tsup.config.ts` using `tsup` with `unplugin-swc` (SWC transpilation), `skipNodeModulesBundle: true`, `treeshake: true`, `splitting: false`, `platform: 'node'`, and `target: 'node18'` (package `engines.node`: `^20.19.0 || >=22.12.0`).

| Build Group   | Entrypoints                                                                                       | Format          | `.d.ts` | Output Files                                                          |
| ------------- | ------------------------------------------------------------------------------------------------- | --------------- | ------- | --------------------------------------------------------------------- |
| Library API   | `src/index.ts`, `src/application/node-api.ts`, `src/rules/index.ts`, `src/reporters/index.ts`, `src/testing/index.ts` | ESM + CJS       | Yes     | `dist/{index,node,rules,reporters,testing}.{js,cjs,d.ts}`             |
| CLI Binary    | `src/cli/bin.ts`                                                                                  | ESM (`#!/usr/bin/env node`) | No | `dist/cli.js`                                                         |
| Workers       | `src/application/workers/execution-worker.ts`, `src/application/workers/type-aware-worker.ts`     | ESM             | No      | `dist/execution-worker.js`, `dist/type-aware-worker.js`               |

Runtime project cache is stored under the analyzed project's configured cache directory (default `node_modules/.cache/ngcompass`) with subdirectories `analysis/`, `artifacts/`, `ast/`, `config/`, `files/`, `meta/`, `plans/`, and `results/`.

## 18. Architecture & Quality Gates

Architectural invariants are enforced as automated tests and scripts in CI:

| Gate                                          | File / Command                                   | What It Enforces                                                                                      |
| --------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Dependency & Boundary Rules                   | `tests/architecture/dependency-rules.spec.ts`    | Enforces `tests/architecture/boundary-matrix.ts` (one-way module imports, zero `@ngcompass/*` imports, `forbidFs`, `forbidAngular`, `forbidConsole` on `rules`, no circular module cycles) |
| Structure & File-Size Rules                   | `tests/architecture/structure-rules.spec.ts`     | Enforces single-package `src/` layout, barrel-only cross-module imports, and file-size budgets        |
| Function Anatomy Gate                         | `tests/architecture/function-anatomy.spec.ts` & `pnpm check:anatomy` | Enforces function length, nesting depth, parameter count, and complexity thresholds (`scripts/check-function-anatomy.ts`) |
| Framework-Neutral Kernel Proof                | `tests/architecture/fake-framework-kernel.spec.ts` | Proves the `core` + `analysis` kernel executes a non-Angular fake `FrameworkAdapter` with zero Angular dependencies |
| Full Verification Pipeline                    | `pnpm ci` (`pnpm typecheck && pnpm test && pnpm build`) | Strict TypeScript checking, full Vitest suite (unit, integration, contract, regression, architecture), and production bundle verification |

## 19. Extensibility Model

- **Adding a rule:** author a self-contained module with `defineRule(...)` declaring typed capability requirements and a `RuleVisitor`, place it under `src/rules/angular/` or `src/rules/shared/`, add it to `src/rules/catalog.ts` (or load it via `config.plugins` / `createNgCompass({ customRules })`), and cover it with semantic and anti-heuristic fixtures using `src/testing/rule-harness.ts`.
- **Adding a framework adapter:** implement `FrameworkAdapter<TProject>` (`src/core/frameworks/`) with framework-namespaced `CapabilityToken`s and `ArtifactProvider`s, then wire it through `createNgCompass({ frameworks })`.
- **Adding a reporter:** implement the `Reporter` interface in `src/reporters/`, keep all I/O behind `FileSystemPort`, and register the format in `src/reporters/factory.ts`.
- **Adding a cache driver:** implement the cache driver/port contract in `src/infrastructure/cache/` and wire it into `createCacheContext()`.

## 20. Summary

ngcompass is structured as a single-package modular monolith with strictly enforced Clean/Hexagonal boundaries. An explicit composition root (`createNgCompass`) wires the framework-neutral analysis kernel, the Angular framework adapter, 47 capability-driven built-in rules across 8 presets, durable multi-tier caching, isolated syntax and type-aware workers, and pure reporters. Automated architecture tests (`dependency-rules`, `structure-rules`, `function-anatomy`, and `fake-framework-kernel`) ensure those boundaries remain intact as the platform evolves.
