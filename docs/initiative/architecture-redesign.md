# NgCompass Architecture Redesign Initiative

## Status

- **Initiative:** First architecture initiative
- **Stage:** Proposed
- **Approach:** Incremental migration; no big-bang rewrite
- **Primary objective:** Make NgCompass more modular, extensible, testable, and maintainable without losing its current analysis capabilities, performance, caching, baseline support, or reporting formats.

## Executive summary

NgCompass already has the stronger technical foundation of a serious Angular static-analysis platform: Angular-aware parsing, syntax and type-aware rules, incremental planning, caching, baselines, workers, and multiple reporters.

The main architectural risk is not a lack of capability. It is that several responsibilities and dependencies have become too tightly connected:

- the execution orchestrator owns too many concerns;
- the engine has runtime knowledge of the rules package;
- registries and executors rely on global mutable state;
- rules receive a broad context instead of explicit capabilities;
- rule registration, metadata, presets, and documentation can drift;
- parsing, caching, planning, worker management, and execution boundaries are not always explicit.

The proposed target is an **Angular-first, framework-neutral modular monolith using ports and adapters, capability-based planning, and an artifact-oriented analysis pipeline**. Angular remains the only framework implemented initially, but it connects through the same adapter boundary that future React, Vue, Astro, or other framework integrations would use.

The central architectural rule is:

> The analysis engine must not know which rules, reporters, cache implementation, CLI, or external analyzers use it. The application composition root connects these modules through stable contracts.

The analysis kernel must also remain framework-neutral:

> Angular-specific parsing, project modeling, capabilities, and rules belong behind the first-party Angular adapter. The core and analysis modules must not import Angular or branch on framework names.

## Goals

1. Establish one-way dependency flow between modules.
2. Remove global registries, global executors, and implicit initialization.
3. Separate orchestration from execution strategies and infrastructure policies.
4. Let every rule declare exactly which analysis capabilities it requires.
5. Parse and compute each analysis artifact once and reuse it safely.
6. Create a single source of truth for rule metadata, execution, documentation, configuration, migrations, and presets.
7. Make native rules and external analyzer results coexist through a common diagnostic model.
8. Preserve or improve cold-run speed, warm-run speed, memory consumption, and diagnostic accuracy.
9. Make the architecture suitable for future Node API, editor integration, custom plugins, and CI services.
10. Migrate incrementally while keeping the CLI and existing rules operational.
11. Publish and version NgCompass as one npm package while preserving strict internal module boundaries.
12. Keep the kernel framework-neutral so future frameworks can be introduced through adapters without redesigning planning, execution, caching, diagnostics, baselines, or reporting.
13. Make execution backends replaceable so performance-critical analysis can migrate incrementally to Rust without rewriting Angular semantic integration.

## Non-goals

- Rewriting all rules at once.
- Replacing AST analysis with regex or text scanning.
- Creating microservices.
- Making every internal strategy a public plugin API.
- Replacing the existing baseline with a health score.
- Publishing every internal module as a separate package.
- Implementing React, Vue, Astro, or other framework adapters during this initiative.
- Inventing a universal template AST that hides important framework semantics.
- Rewriting the entire product in Rust during the architecture redesign.
- Reimplementing the Angular compiler, Angular template type checking, or the TypeScript type system in Rust.
- Sacrificing Angular-aware accuracy to achieve a pure-Rust implementation.
- Breaking existing CLI commands or report formats without a compatibility path.

## Architectural principles

### 1. Modular monolith

NgCompass should remain one deployable product with strongly enforced internal boundaries. Modularity should come from contracts and dependency rules, not from maximizing the number of packages.

### 2. Dependency inversion

High-level analysis policies depend on abstractions. Filesystem access, Git commands, workers, disk caching, parsers, reporters, and rule collections are injected implementations.

### 3. Capability-based rules

A rule declares what it needs through typed capability tokens, such as source text, TypeScript AST, Angular template AST, Angular TypeChecker, framework project model, or component graph. It does not receive an unrestricted service container.

### 4. Artifact-oriented analysis

Parsed and computed analysis data are represented as versioned artifacts with content hashes and dependencies. Artifacts are created lazily, deduplicated, cached, and invalidated centrally.

### 5. Explicit composition

The CLI or Node API creates registries, strategies, adapters, caches, and reporters. No module relies on global configuration or hidden initialization order.

### 6. Stable core, replaceable edges

Diagnostics, rule contracts, locations, capabilities, and analysis requests belong to the stable core. Cache drivers, worker implementations, Git providers, external analyzers, and reporters remain replaceable adapters.

### 7. Accuracy before rule count

Semantic and AST-backed analysis remains the preferred implementation. Heuristic rules must declare their analysis kind and confidence so users can judge their reliability.

### 8. Angular-first, framework-neutral kernel

NgCompass remains an Angular-focused product. However, Angular is treated as a first-party framework adapter rather than a special case embedded in the engine. Framework-neutral infrastructure is generalized only where Angular already needs a real abstraction; unused framework implementations and speculative compatibility layers are not created.

### 9. Measured native acceleration

Rust is an implementation option for proven performance-critical paths, not an architectural identity. Native components are introduced behind stable backend contracts only after diagnostic parity, performance, memory, packaging, and maintenance costs are measured. Angular semantic analysis remains in TypeScript while it depends on the official Angular compiler ecosystem.

## Target architecture

```mermaid
flowchart TB
    ENTRY["Entry points<br/>CLI · Node API · CI"] --> APP["Application layer<br/>Analyze · Doctor · Baseline"]
    APP --> KERNEL["Analysis kernel<br/>Plan · Execute · Aggregate"]
    APP --> EXT["Extensions<br/>Rules · Reporters · Integrations"]
    APP --> FW["Framework adapters<br/>Angular first"]
    KERNEL --> CONTRACTS["Core contracts<br/>Diagnostics · Rule API · Capabilities"]
    KERNEL --> BACKENDS["Execution backends<br/>Rust native · Node semantic"]
    EXT --> CONTRACTS
    FW --> CONTRACTS
    KERNEL --> PORTS["Infrastructure ports<br/>Cache · Workers · Filesystem · Git"]
    INFRA["Infrastructure adapters<br/>Disk · Memory · Processes"] --> PORTS
```

### Required dependency direction

```text
entrypoints -> application -> analysis -> core
                         \-> extensions -> core
                         \-> framework adapters -> core/languages

infrastructure adapters -> infrastructure ports/core
```

### Forbidden dependencies

```text
analysis -> built-in rules
analysis -> Angular, React, Vue, Astro, or any framework adapter
core -> infrastructure
core -> framework parser or framework project model
rules -> CLI
reporters -> analysis internals
plugins -> private worker or planner implementation
```

## Distribution and internal module model

NgCompass should be released as **one npm package** named `ngcompass` rather than seven independently versioned packages. The architectural areas described in this initiative are internal modules and folders inside that package. See **[redesign/folder-structure.md](./redesign/folder-structure.md)** for the canonical, ticket-enforced directory layout, dependency matrix, and migration mapping.

```text
ngcompass/
|- src/
|  |- core/                 # Diagnostics, rule contracts, ports, shared types
|  |- analysis/             # Planning, execution, artifacts, aggregation (I/O-free)
|  |- languages/            # TypeScript, JavaScript, and styles
|  |- frameworks/
|  |  `- angular/           # First-party Angular adapter and project model
|  |- rules/
|  |  |- presets/           # Recommended, strict, modern, performance, SSR presets
|  |  |- shared/            # Language-level or genuinely portable rules
|  |  `- angular/           # Angular-specific built-in rules
|  |- infrastructure/       # Concrete Node fs, cache, worker, git, and logging adapters
|  |- reporters/            # Console, JSON, SARIF, HTML, Markdown, diagrams
|  |- integrations/         # Git, GitHub, migrations, and external analyzers
|  |- application/          # Analyze, baseline, configuration, composition root, Node API
|  |- cli/                  # Thin CLI commands and binary entry point
|  `- testing/              # Public rule harness, fake framework adapter, in-memory ports
|- crates/
|  `- analysis-engine/      # Optional Rust-native execution backend (future)
|- tests/                   # All unit, integration, contract, regression, architecture, performance tests & fixtures
|- package.json
`- tsconfig.json
```

The modules remain architecturally separate even though they share one npm distribution unit:

| Internal module | Responsibility |
| --- | --- |
| `core` | Diagnostics, rule contracts, source locations, capabilities, infrastructure ports, shared identifiers |
| `analysis` | Planning, execution coordination, artifact lifecycle, aggregation (strictly I/O-free) |
| `languages` | Reusable TypeScript, JavaScript, and style artifacts and parsing services |
| `frameworks/angular` | Angular detection, template parsing, project model, Angular capabilities, and adapter |
| `rules/shared` | Language-level rules that are genuinely framework-independent |
| `rules/angular` | Angular-specific built-in rule definitions |
| `infrastructure` | Concrete port adapters for Node filesystem, memory/disk caches, worker pools, Git, and logging |
| `reporters` | Console, JSON, SARIF, HTML, Markdown, diagram, and agent-oriented output |
| `integrations` | Oxlint, Angular ESLint, Angular migrations, and future external analyzers |
| `application` | Product use cases, configuration, baseline, composition root, and public Node API |
| `cli` | Thin CLI commands and binary entry point |
| `testing` | Public rule harness, fake `FrameworkAdapter`, and deterministic in-memory port adapters |

This gives users one installation and one coordinated version:

```bash
npm install --save-dev ngcompass
npx ngcompass analyze
```

The package may expose carefully selected public APIs through subpath exports without creating additional npm packages:

```json
{
  "name": "ngcompass",
  "exports": {
    ".": "./dist/index.js",
    "./node": "./dist/application/node-api.js",
    "./rules": "./dist/rules/public-api.js",
    "./reporters": "./dist/reporters/public-api.js",
    "./testing": "./dist/testing/public-api.js"
  }
}
```

An internal module should become a separately published package only when it has a proven independent consumer and release lifecycle. The first possible candidate is `@ngcompass/plugin-api`, but it should be created only when third-party rule authors need to depend on stable contracts without installing the complete CLI.

The default remains: **one package, one version, one release pipeline**.

### Native distribution implications

The user-facing installation remains:

```bash
npm install --save-dev ngcompass
```

Native Rust delivery may still require platform-specific binary artifacts for Windows, Linux, macOS, CPU architecture, and Linux libc variants. The preferred product experience is one root `ngcompass` package that selects the correct native artifact automatically. Platform packages, if required by the chosen native toolchain, are private distribution details rather than public NgCompass APIs.

The alternatives must be evaluated explicitly:

| Distribution approach | Advantage | Cost |
| --- | --- | --- |
| Root package plus platform optional dependencies | Reliable installation without postinstall downloads | Multiple internal npm artifacts |
| All native binaries in one package | Literally one npm artifact | Large download for every user |
| Postinstall binary download | Small root package | Network, proxy, security, and offline-install risks |
| WebAssembly | Portable artifact | May reduce filesystem, threading, memory, and native integration benefits |

The architectural requirement is one user-facing package and coordinated versioning. It does not require forcing every operating-system binary into one physical archive.

### Mapping from the current packages

| Current package | Target internal location |
| --- | --- |
| `common` | `src/core` |
| `ast` | Generic language artifacts in `src/languages`; Angular-specific artifacts in `src/frameworks/angular` |
| `engine` and `planner` | `src/analysis` |
| `scanner` | `src/analysis/workspace` |
| `cache` | Ports in `src/analysis`; implementations in internal infrastructure adapters |
| `baseline` | `src/application/baseline` |
| `config` | `src/application/configuration` |
| `rules` | `src/rules`, with no dependency on analysis internals |
| `reporters` | `src/reporters`, consuming only public diagnostic contracts |
| `cli` | `src/cli`, as composition root and command adapter |

Physical consolidation into one package should happen after the dependency boundaries are proven. Moving files first would only relocate the existing coupling. During migration, compatibility packages may temporarily re-export the new implementation, but the target release model is a single npm package.

### Enforcing boundaries inside one package

Using one npm package must not turn the codebase into one undifferentiated module. Boundaries should be enforced through:

- a public entry point for every internal module;
- forbidden deep imports across modules;
- automated dependency and cycle checks;
- architecture tests in CI;
- TypeScript path aliases or import rules that express the allowed dependency graph;
- private implementation folders that are not exported from `package.json`.

Example:

```ts
// Allowed: import through the module's public API.
import { Diagnostic } from '../core';

// Forbidden: depend on another module's private implementation.
import { Diagnostic } from '../core/diagnostics/internal/diagnostic';
```

Npm packages are distribution boundaries. Internal modules, public entry points, and dependency rules are the architectural boundaries.

## Framework extension architecture

### Framework adapter contract

Every supported framework connects through a stable adapter contract:

```ts
export interface FrameworkAdapter<TProject = unknown> {
  readonly id: string;
  readonly version: string;

  detect(workspace: Workspace): Promise<FrameworkDetection>;

  createProject(
    workspace: Workspace,
    detection: FrameworkDetection,
  ): Promise<TProject>;

  artifactProviders(): ArtifactProvider[];
  capabilities(): CapabilityDefinition[];
  rules(): RuleDefinition[];
}
```

The first implementation is the Angular adapter:

```ts
const angularAdapter: FrameworkAdapter<AngularProject> = {
  id: 'angular',
  version: '1',
  detect: detectAngularWorkspace,
  createProject: createAngularProject,
  artifactProviders: () => angularArtifactProviders,
  capabilities: () => angularCapabilities,
  rules: () => angularRules,
};
```

The CLI registers it in the composition root:

```ts
const application = createNgCompass({
  frameworks: [angularAdapter],
  reporters,
  cache,
  executionStrategies,
});
```

A future framework integration registers another adapter. The analysis kernel must not require a new conditional branch or framework-specific import.

### No universal framework AST

Angular templates, React JSX, Vue single-file components, and Astro components have different syntax and semantics. They should share artifact and diagnostic contracts, not one lossy universal AST.

Future adapters may provide namespaced artifacts such as:

```text
angular.template.ast
angular.type-checker
react.jsx.ast
vue.sfc
vue.template.ast
astro.component.ast
```

### Shared and framework-specific rules

| Rule category | Example | Ownership |
| --- | --- | --- |
| Language-level | A TypeScript correctness check | `rules/shared` |
| Angular-specific | Angular signals or lifecycle usage | `rules/angular` |
| Template-specific | Angular control flow or bindings | `rules/angular` |
| General security | Dangerous DOM operation with identical semantics | Shared only when equivalence is proven |
| Framework security | Angular sanitizer bypass | `rules/angular` |

Similar concepts across frameworks do not automatically justify shared implementations. Sharing is allowed only when semantics, fixes, and false-positive behavior are genuinely equivalent.

### Multi-framework workspaces

Framework detection and project identity must allow a workspace to contain more than one project or framework. Each project receives its own adapter, capability plan, cache namespace, and compatibility metadata. Cache keys must include at least:

- framework adapter ID and version;
- parser version;
- project identity and configuration hash;
- artifact capability ID;
- source content or dependency hash.

Diagnostics include framework and provider provenance so reports remain explainable.

## Core contracts

### Rule definition

Every rule becomes one self-contained definition:

```ts
export interface RuleDefinition<TOptions = unknown> {
  meta: RuleMetadata;
  requirements: RuleRequirements;
  optionsSchema?: RuleOptionsSchema<TOptions>;
  create(context: RuleCreationContext, options: TOptions): RuleHandler;
}
```

Example:

```ts
export const noNestedSubscribeRule: RuleDefinition<Options> = {
  meta: {
    id: 'rxjs-no-nested-subscribe',
    title: 'Avoid nested subscriptions',
    category: 'correctness',
    tags: ['rxjs', 'reactivity'],
    defaultSeverity: 'warning',
    confidence: 'high',
    minAngularVersion: 16,
    docsUrl: '/rules/rxjs-no-nested-subscribe',
  },
  requirements: {
    scope: 'file',
    capabilities: [typescriptAst],
  },
  optionsSchema,
  create(context, options) {
    return {
      onCallExpression(node) {
        // Rule implementation
      },
    };
  },
};
```

The same definition generates or supplies:

- runtime registry entries;
- configuration validation;
- CLI rule listings;
- presets;
- website documentation;
- SARIF metadata;
- examples;
- migration recommendations;
- fixability and confidence information.

This removes the need for a large manual `register-all` file.

### Capabilities

Capabilities use typed, namespaced tokens instead of a closed union containing framework-specific members:

```ts
export interface CapabilityToken<T> {
  readonly id: string;
  readonly version: string;
}

export const sourceText =
  defineCapability<string>('source.text', '1');

export const typescriptAst =
  defineCapability<TypeScriptAst>('typescript.ast', '1');

export const angularTemplateAst =
  defineCapability<AngularTemplateAst>('angular.template.ast', '1');

export const angularTypeChecker =
  defineCapability<AngularTypeChecker>('angular.type-checker', '1');
```

The token carries the artifact type while its ID remains serializable for planning, caching, workers, and diagnostics.

Requirements may be mandatory or optional:

```ts
requirements: {
  capabilities: [
    angularTemplateAst,
    angularProject,
    { capability: angularTypeChecker, optional: true },
  ],
}
```

The planner combines all requirements into one capability plan. Expensive artifacts such as TypeChecker or project graph are created only when at least one selected rule requires them.

### Diagnostic model

```ts
export interface Diagnostic {
  fingerprint: string;
  ruleId: string;
  severity: Severity;
  category: Category;
  tags: string[];
  confidence: 'high' | 'medium' | 'low';
  analysisKind: 'semantic' | 'syntax' | 'heuristic';
  message: string;
  suggestion?: string;
  location: SourceLocation;
  relatedLocations?: SourceLocation[];
  fix?: Fix;
  migration?: MigrationReference;
  provenance: {
    provider: string;
    engineVersion: string;
    frameworkId?: string;
    frameworkAdapterVersion?: string;
  };
}
```

This model makes native findings, Angular ESLint findings, Oxlint findings, and future provider findings comparable without pretending they have equal confidence.

## Analysis Artifact Store

All parsed and computed data should be accessed through a central artifact abstraction:

```ts
export interface AnalysisArtifactStore {
  get<T>(
    capability: CapabilityToken<T>,
    subject: ArtifactSubject,
  ): Promise<Artifact<T>>;

  has(
    capability: CapabilityToken<unknown>,
    subject: ArtifactSubject,
  ): Promise<boolean>;
}
```

```ts
export interface Artifact<T> {
  key: string;
  contentHash: string;
  value: T;
  dependencies: string[];
  createdAt: number;
}
```

The store owns:

- lazy materialization;
- reuse within one run;
- memory caching;
- persistent caching;
- dependency tracking;
- invalidation;
- serialization where supported;
- cache metrics.

The engine should not know whether an artifact was loaded from memory, disk, or newly computed.

## Execution architecture

### Small coordinator

```ts
export class AnalysisCoordinator {
  constructor(
    private readonly planner: AnalysisPlanner,
    private readonly strategies: ExecutionStrategyRegistry,
    private readonly aggregator: DiagnosticAggregator,
  ) {}

  async analyze(request: AnalysisRequest): Promise<AnalysisResult> {
    const plan = await this.planner.createPlan(request);
    const outputs = await this.strategies.execute(plan);
    return this.aggregator.aggregate(outputs);
  }
}
```

### Execution strategies

```text
ExecutionStrategy
|- InProcessSyntaxStrategy
|- WorkerSyntaxStrategy
|- TypeAwareProcessStrategy
|- ProjectAnalysisStrategy
|- RustNativeSyntaxStrategy
`- AngularSemanticWorkerStrategy
```

### Independent execution policies

```text
WorkerPool
TimeoutPolicy
RetryPolicy
MemoryPolicy
FailureIsolationPolicy
ProgressPublisher
```

The coordinator selects and combines strategies. It does not implement worker lifecycle, retry behavior, memory protection, or reporting itself.

## Replaceable analysis backends

The redesigned application must support multiple execution implementations behind one contract:

```ts
export interface AnalysisBackend {
  readonly id: string;
  readonly version: string;

  supports(request: AnalysisRequest): boolean;
  analyze(request: AnalysisRequest): Promise<AnalysisResult>;
}
```

The initial implementation remains TypeScript. A Rust backend can then replace selected responsibilities without changing rule configuration, diagnostics, baselines, reporters, or CLI behavior.

```text
AnalysisCoordinator
|- RustAnalysisBackend
|  |- workspace scanning
|  |- file hashing and cache keys
|  |- JavaScript/TypeScript parsing with Oxc
|  |- syntax-only rules
|  |- import and dependency graph
|  |- parallel execution
|  `- diagnostic aggregation
|
`- AngularSemanticBackend
   |- @angular/compiler
   |- @angular/compiler-cli integration
   |- Angular template AST
   |- Angular project and component model
   |- template type checking
   `- Angular semantic rules
```

### Why the target is hybrid rather than pure Rust

Rust is a strong fit for scanning, hashing, caching, parallel scheduling, JavaScript and TypeScript syntax parsing, AST traversal, syntax-only rules, graph construction, and diagnostic aggregation. Oxc already exposes its parser and compiler infrastructure as Rust crates.

Angular semantic accuracy still depends on the official TypeScript-based Angular compiler. Angular template type checking creates TypeScript type-check blocks and evaluates them through the TypeScript program. Reimplementing that system in Rust would create a second Angular compiler that NgCompass would have to maintain across Angular releases.

The TypeScript native compiler is implemented in Go rather than Rust. Type-aware integrations can therefore use an external TypeScript service or Angular worker, but a Rust rewrite does not automatically provide a compatible TypeScript checker.

The target decision is:

> Move the performance-sensitive analysis hot path to Rust when benchmarks justify it. Keep Angular compiler integration and Angular semantic analysis in TypeScript until an official stable native interface makes replacement economically and technically sound.

### Process boundary first

The first Rust implementation should run as an isolated sidecar process rather than an in-process native addon. This provides:

- crash and memory-failure isolation;
- an explicit protocol that can be characterized and versioned;
- simpler comparison between TypeScript and Rust backends;
- independent heap limits and worker recovery;
- fewer native-lifetime interactions with the Node process.

Requests should be exchanged per project or file batch, never once per AST node. The protocol carries analysis requests, capability identifiers, source or file references, configuration hashes, and normalized diagnostics.

N-API may be evaluated later if profiling proves that process communication is a meaningful bottleneck. It must not be selected only because it appears architecturally cleaner.

### Rule placement during migration

| Rule type | Initial runtime | Long-term candidate |
| --- | --- | --- |
| Shared JS/TS syntax rule | TypeScript | Rust |
| Angular decorator syntax rule | TypeScript | Rust when it needs no Angular compiler state |
| Angular template syntax rule | TypeScript Angular adapter | TypeScript unless a proven native parser exists |
| Angular semantic rule | TypeScript Angular adapter | TypeScript |
| TypeScript type-aware rule | TypeScript or native TypeScript service | External semantic service |
| Third-party JavaScript rule | JavaScript extension host | JavaScript extension host |

The Rust backend must return the same public `Diagnostic` model and stable fingerprints as the TypeScript implementation. Runtime language must not be observable through report formats except through optional provenance and performance metadata.

### Technology references

- [Oxc Rust parser architecture](https://oxc.rs/docs/learn/architecture/parser)
- [Angular compiler npm packages](https://angular.dev/reference/configs/npm-packages)
- [Angular compiler incremental and template type-checking design](https://github.com/angular/angular/blob/main/packages/compiler-cli/src/ngtsc/incremental/README.md)
- [NAPI-RS getting started and native distribution](https://napi.rs/docs/introduction/getting-started)
- [TypeScript 7 native compiler announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)

## Infrastructure ports

Core and analysis modules should not directly access the filesystem, child processes, Git, console, or disk cache.

```ts
export interface FileSystemPort {
  read(path: string): Promise<string>;
  glob(patterns: string[]): Promise<string[]>;
}

export interface WorkerPort {
  execute(job: WorkerJob): Promise<WorkerResult>;
}

export interface CachePort {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
}

export interface GitPort {
  changedFiles(base?: string): Promise<string[]>;
}
```

Production implementations use Node, Git, disk, memory, and child processes. Tests use deterministic in-memory adapters.

## Explicit composition and removal of global state

The following patterns should be removed:

```ts
getGlobalRegistry();
configureRuleExecutor();
let currentExecutor;
```

The entry point explicitly composes the application:

```ts
const registry = new RuleRegistry({ rules: builtinRules });

const artifacts = new CachedArtifactStore({
  memory: new MemoryCache(),
  persistent: new DiskCache(cacheDirectory),
});

const application = createNgCompass({
  registry,
  artifacts,
  frameworks: [angularAdapter],
  reporters,
  executionStrategies,
});
```

Benefits:

- isolated and parallel tests;
- multiple analyses in the same process;
- workspace-specific rules;
- a clean Node API;
- safer editor and server integration;
- no implicit initialization order.

## Rule organization

Built-in rules should be separated into shared and Angular-specific ownership, then grouped by analysis domain:

```text
src/rules/
|- shared/
|  |- correctness/
|  `- security/
`- angular/
   |- correctness/
   |- performance/
   |- architecture/
   |- security/
   |- accessibility/
   `- modernization/
      |- signals/
      |- standalone/
      `- control-flow/
```

Each rule owns a self-contained production folder under `src/rules/`, while its unit tests and fixtures live strictly under `tests/` (per `GUIDELINES.md` §10 and [folder-structure.md](./redesign/folder-structure.md)):

```text
src/rules/angular/reactivity/rxjs-no-nested-subscribe/
|- index.ts
|- rule.ts
`- options.ts

tests/unit/rules/angular/reactivity/rxjs-no-nested-subscribe.spec.ts
tests/fixtures/rules/angular/reactivity/rxjs-no-nested-subscribe/
|- valid/
`- invalid/
```

## Public extension model

Only stable, high-value extension points should be public:

```ts
export interface NgCompassPlugin {
  name: string;
  frameworks?: FrameworkAdapter[];
  rules?: RuleDefinition[];
  reporters?: Reporter[];
  analyzers?: AnalyzerProvider[];
  workspaceProviders?: WorkspaceProvider[];
}
```

The following should remain private until proven stable:

- planner internals;
- worker lifecycle;
- retry and memory policies;
- cache invalidation implementation;
- internal AST traversal structures.

## End-to-end analysis pipeline

```text
1. Detect workspace and projects
2. Load and validate configuration
3. Discover source files
4. Select framework adapters for detected projects
5. Build framework project models
6. Resolve shared rules, framework rules, presets, and plugins
7. Build the capability plan
8. Materialize required language and framework artifacts
9. Execute syntax rules
10. Execute semantic and project rules
11. Normalize diagnostics
12. Apply suppressions and baseline
13. Produce reports and exit status
```

Every stage must have explicit input/output contracts and independent timing metrics.

## Product capabilities enabled by the redesign

The redesign should make the following additions easier without coupling them to the engine:

- Markdown and agent-oriented reports;
- `--changed` and `--since <ref>` analysis scopes;
- Angular migration recommendations;
- compatibility tiers by Angular version;
- optional Oxlint and Angular ESLint providers;
- generated rule documentation;
- confidence and provenance in findings;
- Node API;
- future editor or language-server integration;
- third-party rules and reporters;
- future React, Vue, Astro, or other adapters without kernel changes.

## Migration plan

### Phase 0 — Characterization and safety net

Before structural changes:

- capture golden diagnostics for representative projects;
- snapshot JSON and SARIF outputs;
- establish cold and warm performance baselines;
- record peak memory for syntax-only and type-aware runs;
- create false-positive and false-negative regression fixtures;
- preserve CLI exit-code behavior;
- add package dependency-cycle checks.

**Exit criterion:** Current behavior and performance can be compared automatically after every migration step.

### Phase 1 — Introduce stable contracts

Create the first versions of:

- `RuleDefinition`;
- `RuleRequirements`;
- typed `CapabilityToken` and capability registry;
- `FrameworkAdapter` and framework detection contracts;
- `Diagnostic`;
- `AnalysisRequest`;
- `AnalysisResult`.

Existing rules continue to operate through compatibility adapters.

**Exit criterion:** New contracts exist without changing user-visible behavior.

### Phase 2 — Correct dependency direction

- Make the CLI the composition root.
- Move Angular detection, parsing, and project modeling behind the Angular adapter.
- Inject the rule registry into the analysis runtime.
- Remove dynamic engine resolution of the rules worker.
- Remove the engine's runtime knowledge of `@ngcompass/rules`.
- Add automated forbidden-import checks.

**Exit criterion:** `analysis` can execute a supplied test rule through a fake framework adapter without importing built-in rules or any Angular module.

### Phase 3 — Remove global state

- Replace the global registry with an injected instance.
- Replace `configureRuleExecutor` with constructor or factory injection.
- Make run-level caches owned by an analysis session.
- Verify multiple independent analyses in one process.

**Exit criterion:** Two analyses with different rule sets can run concurrently without state leakage.

### Phase 4 — Decompose the orchestrator

Extract:

- execution strategies;
- worker pool;
- timeout and retry policies;
- memory policy;
- failure isolation;
- progress publishing;
- result aggregation.

**Exit criterion:** The coordinator contains workflow coordination only and no worker implementation details.

### Phase 5 — Introduce the Artifact Store

- Place existing parsers behind artifact providers.
- Add run-local artifact deduplication.
- Move persistent cache access behind the store.
- Track dependencies and invalidation centrally.
- Add artifact-level metrics.

**Exit criterion:** A file or project artifact is computed at most once per analysis run unless explicitly invalidated.

### Phase 6 — Migrate rules by category

Recommended order:

1. syntax-only TypeScript rules;
2. template rules;
3. style rules;
4. type-aware rules;
5. project-level rules.

Each migrated rule receives only declared capabilities and becomes a self-contained `RuleDefinition`.

Angular rules move under `rules/angular`; only rules proven framework-independent move under `rules/shared`.

**Exit criterion:** All built-in rules use the new rule API and the manual registration layer is removed.

### Phase 7 — Consolidate into one npm package

After dependency boundaries are stable:

- create the single `ngcompass` package and its internal module folders;
- merge engine and planner into `src/analysis`;
- move AST and Angular-specific modeling into `src/angular`;
- replace `common` with focused contracts in `src/core`;
- move scanner and cache implementations behind internal modules and ports;
- expose only approved public APIs through package subpath exports;
- add forbidden deep-import and dependency-cycle checks;
- verify `core` and `analysis` contain no Angular imports or framework-name branches;
- replace multi-package publishing with one version and one release pipeline;
- keep temporary compatibility re-exports only for the agreed migration window.

**Exit criterion:** Users install one npm package, all internal boundaries are enforced automatically, and the release process publishes one coordinated version.

### Phase 8 — Extend product experience

- add Markdown and agent reporters;
- add `--changed` and `--since` scopes;
- add migrations and actionable next steps;
- generate docs and config schema from rule definitions;
- add optional external analyzer adapters;
- expose a stable Node API.

**Exit criterion:** The improved architecture produces visible user value and supports integrations without engine modifications.

## Post-redesign Rust migration track

Rust migration begins only after the architecture phases establish stable contracts and behavioral baselines.

### Rust Phase A — Feasibility spike

Implement a disposable but production-shaped Rust prototype containing:

- workspace file discovery;
- Oxc parsing;
- one single-pass traversal;
- three representative syntax-only rules;
- normalized diagnostic serialization.

Run the TypeScript and Rust implementations on the same representative Angular projects.

**Exit criterion:** Diagnostic fingerprints and source locations match, and measured speed or memory improvements justify continued investment.

### Rust Phase B — Native syntax backend

- implement the versioned sidecar protocol;
- move syntax-only JS/TS rules in small groups;
- migrate hashing and cache-key calculation;
- preserve the TypeScript backend as a comparison and fallback path;
- add cross-platform binary builds.

**Exit criterion:** The Rust backend can execute all selected syntax rules with golden-output parity on supported platforms.

### Rust Phase C — Scanning, cache, and graph acceleration

- migrate workspace scanning;
- migrate artifact hashing and dependency tracking;
- migrate import graph construction;
- migrate parallel syntax execution and aggregation;
- measure cold, warm, and incremental analysis separately.

**Exit criterion:** Native execution improves the measured bottlenecks without regressing cache correctness, startup time, or operational reliability.

### Rust Phase D — Angular semantic bridge

- keep Angular parsing and semantics inside the Node worker;
- batch project and file requests across the process boundary;
- normalize Angular findings into the shared diagnostic model;
- isolate Node and Rust memory limits and failure recovery;
- verify that mixed Rust and TypeScript results remain deterministic.

**Exit criterion:** A complete analysis run combines Rust syntax findings and TypeScript Angular semantic findings transparently.

### Rust Phase E — Packaging decision

Compare:

- sidecar binary distribution;
- N-API binding;
- platform optional packages;
- a WebAssembly fallback;
- TypeScript-only fallback behavior.

**Exit criterion:** Installation remains reliable on the supported Windows, Linux, and macOS matrix with one user-facing NgCompass version.

## Quality gates

Every phase must satisfy:

- no unexpected diagnostic changes;
- no new package cycles;
- no forbidden imports;
- stable JSON and SARIF contracts, or an explicitly versioned change;
- no significant cold-run regression without documented justification;
- warm-run performance remains within the agreed budget;
- peak memory remains within the agreed budget;
- type-aware worker failures remain isolated;
- cache invalidation tests pass;
- all new modules have public-entry-point tests;
- a fake framework adapter exercises detection, capability planning, execution, caching, and normalized reporting;
- cache keys include framework adapter and parser versions;
- Rust and TypeScript backends produce equivalent fingerprints and source locations for migrated rules;
- native-backend failure cannot corrupt caches or prevent the Angular semantic backend from reporting a controlled failure;
- supported native binaries install and execute across the declared OS, architecture, and libc matrix;
- all migrated rules include valid, invalid, and edge-case fixtures.

Suggested architecture tests:

```text
core imports nothing from other NgCompass packages
analysis does not import rules, reporters, CLI, or infrastructure adapters
core and analysis do not import Angular or any other framework
framework adapters import only core, language services, and their own public dependencies
rules import only core and declared language/framework public contracts
reporters import only core result contracts
integrations cannot import analysis internals
CLI is allowed to compose every public module
```

## Success metrics

The initiative is successful when:

- the analysis package runs with an externally supplied registry;
- no global mutable execution state remains;
- two analyses can run concurrently in one process;
- adding a rule does not require editing a central registration file;
- rule documentation and configuration metadata are generated from the rule definition;
- expensive capabilities are created only when required;
- every diagnostic reports provenance, confidence, and analysis kind;
- Angular is registered only through the composition root;
- a fake framework adapter can run end to end without Angular dependencies;
- adding a framework requires new adapter, capabilities, artifacts, and rules, but no kernel modification;
- the coordinator is small and contains no worker, cache-driver, or parser implementation;
- existing baseline, SARIF, HTML, JSON, and console behavior remains available;
- cold, warm, and type-aware benchmarks meet agreed performance budgets.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Large rewrite introduces regressions | Migrate behind adapters and keep golden output tests |
| New abstraction slows execution | Benchmark every phase and keep hot paths measurable |
| Plugin API freezes too early | Keep internals private; publish only proven contracts |
| Premature multi-framework abstraction adds complexity | Implement Angular only; generalize contracts only where the Angular implementation proves the boundary |
| Universal AST loses framework semantics | Use namespaced, framework-owned typed artifacts instead |
| One package becomes an unstructured codebase | Enforce internal module boundaries, public entry points, forbidden deep imports, and architecture tests |
| Artifact invalidation becomes incorrect | Store explicit hashes and dependency relationships; add mutation tests |
| Rule migrations change findings | Compare diagnostic fingerprints and fixture snapshots |
| Type-aware analysis still consumes too much memory | Lazy capabilities, project partitioning, memory policies, process isolation |
| External analyzers create duplicate findings | Normalize provenance and add deterministic deduplication policies |
| Rust rewrite duplicates Angular compiler behavior | Keep Angular parsing and semantics in the official TypeScript ecosystem |
| Native binaries complicate npm releases | Keep one root package and automate platform artifact production and selection |
| Rust and TypeScript results drift | Run golden parity suites and compare stable diagnostic fingerprints |
| IPC eliminates native performance gains | Batch work at project or file-group level and profile before adopting N-API |
| Two-language codebase increases contributor cost | Keep the boundary narrow, document ownership, and migrate only measured hot paths |

## Recommended first implementation tickets

1. **Characterization suite and architecture benchmarks**
2. **Framework-neutral core diagnostic, capability, and rule contracts**
3. **FrameworkAdapter contract and fake-adapter architecture test**
4. **First-party Angular adapter extraction**
5. **Injected RuleRegistry and removal of global registry**
6. **Composition root and removal of engine-to-rules dependency**
7. **Execution strategy interfaces and orchestrator decomposition**
8. **Framework-aware Analysis Artifact Store**
9. **Migrate one shared syntax rule as reference implementation**
10. **Migrate Angular template and type-aware reference rules**
11. **Generated rule catalog and documentation**
12. **Single-package consolidation after boundary validation**

### Follow-on Rust implementation tickets

1. **AnalysisBackend contract and TypeScript reference backend**
2. **Rust/Oxc syntax-analysis feasibility spike**
3. **Cross-backend golden diagnostic parity harness**
4. **Versioned Rust sidecar protocol**
5. **Migrate representative syntax-only rules**
6. **Native scanning, hashing, and cache-key implementation**
7. **Angular semantic Node-worker bridge**
8. **Cross-platform binary build and npm installation matrix**

These are follow-on tickets, not prerequisites for completing the architectural redesign.

## Definition of done for the initiative

The initiative is complete when:

- dependency direction is enforced automatically;
- the engine has no knowledge of built-in rules;
- global registries and executors are removed;
- the coordinator delegates execution and infrastructure behavior;
- rules declare explicit capabilities;
- artifacts are created and invalidated centrally;
- built-in rules use the unified definition format;
- documentation, presets, and schemas derive from rule metadata;
- existing user-facing behavior has a tested compatibility path;
- the new design is documented for maintainers and contributors;
- NgCompass is installed and released as one npm package with one coordinated version;
- internal module boundaries are enforced without relying on npm package boundaries;
- `core` and `analysis` have no Angular dependencies;
- Angular is implemented and registered through the first-party framework adapter;
- typed namespaced capabilities preserve framework-specific AST and semantic models;
- the fake-adapter test proves another framework can integrate without kernel changes;
- the backend contract allows a Rust engine to replace selected hot paths without changing CLI, configuration, diagnostics, baseline, or reporter contracts;
- Angular semantic analysis remains isolated behind its TypeScript adapter rather than being reimplemented in Rust;
- performance and memory budgets are met.

## Final architectural decision

NgCompass will evolve as a modular static-analysis platform with:

1. one-way dependency flow;
2. capability-based planning;
3. instance-based composition;
4. artifact-oriented execution;
5. explicit infrastructure ports;
6. self-contained rule definitions;
7. one npm package with enforced internal modules;
8. one version and one release pipeline;
9. a framework-neutral kernel with Angular as the first-party adapter;
10. typed, namespaced framework capabilities rather than a universal AST;
11. an extension path for future frameworks without implementing them prematurely;
12. replaceable TypeScript and Rust execution backends;
13. a hybrid migration path that keeps Angular compiler integration in TypeScript;
14. diagnostic parity and benchmark gates before every native migration phase;
15. incremental migration rather than a rewrite.

This preserves NgCompass's strongest differentiators—Angular-aware semantic analysis, incremental execution, caching, baseline adoption, and CI reporting—while making the system easier to extend, test, understand, and operate.
