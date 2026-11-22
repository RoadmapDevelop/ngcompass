# NgCompass Rule Coverage Expansion Initiative

## Status

- **Initiative:** Second major initiative
- **Stage:** Proposed
- **Relationship:** Builds on the Architecture Redesign Initiative
- **Primary objective:** Expand NgCompass rule coverage in a measurable, high-confidence way while controlling false positives, runtime cost, memory usage, documentation drift, and maintenance burden.

## Executive summary

NgCompass should significantly expand its rules, but raw rule count must not become the primary success metric. A static-analysis product becomes valuable when it covers the important failure modes of real Angular applications and developers trust its findings.

This initiative introduces:

- a formal Angular coverage model;
- a gap-analysis process for the current rule catalog;
- rule confidence and analysis-kind classifications;
- a prioritized multi-wave rule roadmap;
- a standard rule lifecycle from proposal to stable release;
- validation corpora and false-positive budgets;
- performance and memory budgets;
- generated documentation and coverage reporting;
- a path from the current catalog toward broad, trusted Angular coverage.

The central product rule is:

> NgCompass will optimize for trusted coverage, not maximum rule count. Every new rule must address a documented Angular risk, declare its analysis requirements, and meet an explicit quality bar.

## Why this initiative matters

The current rule catalog demonstrates the engine's capabilities across TypeScript, Angular templates, styles, RxJS, signals, performance, and maintainability. However, broad adoption requires stronger coverage in areas such as:

- modern Angular migrations;
- template correctness and accessibility;
- security-sensitive APIs;
- SSR and hydration;
- routing and lazy loading;
- dependency injection;
- HTTP and interceptors;
- forms;
- project configuration;
- architecture boundaries;
- testability;
- project-wide performance patterns.

Competitors can expose a large catalog quickly through text and regex checks. NgCompass should differentiate itself by using Angular-aware AST and semantic analysis wherever it materially improves accuracy.

## Goals

1. Establish a complete inventory of the current rule catalog.
2. Measure coverage by Angular domain and risk, not only by rule count.
3. Identify duplicate, overlapping, missing, weak, and obsolete rules.
4. Prioritize high-impact correctness, security, performance, and modernization gaps.
5. Expand the catalog through controlled delivery waves.
6. Define quality gates for accuracy, performance, memory, documentation, and fixes.
7. Introduce transparent confidence and analysis-kind metadata.
8. Create repeatable templates for implementing and reviewing rules.
9. Generate the public rule catalog and coverage matrix from rule metadata.
10. Make third-party rule contribution safe and maintainable.

## Non-goals

- Adding rules only to reach a marketing number.
- Reimplementing generic TypeScript lint rules already covered well by Oxlint or ESLint.
- Treating heuristic and semantic findings as equally reliable.
- Enabling every new rule as an error by default.
- Adding automatic fixes before detection quality is established.
- Expanding the catalog without performance and false-positive measurements.
- Duplicating Angular ESLint rules without a clear accuracy or workflow benefit.
- Shipping rules without fixtures, documentation, ownership, or version compatibility metadata.

## Definition of coverage

Coverage has four dimensions.

### 1. Domain coverage

Which Angular concerns are analyzed?

```text
Components and directives
Templates and rendering
Signals and reactivity
RxJS and subscriptions
Dependency injection
Change detection
Forms
Router
HTTP and data access
SSR and hydration
Security
Accessibility
Performance
Styles and encapsulation
Testing and testability
Architecture and project structure
Configuration and build health
Modernization and migrations
```

### 2. Analysis-depth coverage

How deeply is each concern analyzed?

```text
Text heuristic
Syntax AST
Angular template AST
Type-aware semantic analysis
Cross-file analysis
Project-graph analysis
Configuration/workspace analysis
```

### 3. Lifecycle coverage

What can the user do with a finding?

```text
Detect
Explain
Link to documentation
Suggest remediation
Apply safe fix
Run official migration
Verify the result
Suppress or baseline intentionally
```

### 4. Version coverage

Which Angular versions and feature generations are supported?

```text
Legacy compatibility
Angular 17 control flow and standalone APIs
Angular 18-20 signals and modernization
Angular 20+ zoneless and SSR patterns
Angular 21+ current best practices
Future preview APIs behind explicit compatibility gates
```

## Coverage model

NgCompass should maintain a generated coverage matrix:

| Domain | Risk weight | Existing rules | High-confidence gaps | Heuristic gaps | Fix coverage | Status |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Correctness | Critical | Generated | Generated | Generated | Generated | Generated |
| Security | Critical | Generated | Generated | Generated | Generated | Generated |
| Performance | High | Generated | Generated | Generated | Generated | Generated |
| SSR and hydration | High | Generated | Generated | Generated | Generated | Generated |
| Reactivity and RxJS | High | Generated | Generated | Generated | Generated | Generated |
| Accessibility | High | Generated | Generated | Generated | Generated | Generated |
| Modernization | Medium | Generated | Generated | Generated | Generated | Generated |
| Maintainability | Medium | Generated | Generated | Generated | Generated | Generated |
| Style and hygiene | Low | Generated | Generated | Generated | Generated | Generated |

The values must be derived from rule metadata rather than maintained manually.

## Rule classification

### Analysis kind

Every rule declares how it reaches its conclusion:

```ts
type AnalysisKind =
  | 'semantic'
  | 'project-graph'
  | 'template-ast'
  | 'syntax-ast'
  | 'configuration'
  | 'heuristic'
  | 'external-provider';
```

### Confidence

```ts
type Confidence = 'high' | 'medium' | 'low';
```

Recommended meaning:

| Confidence | Meaning | Default behavior |
| --- | --- | --- |
| High | Finding has strong semantic or structurally certain evidence | May participate in strict CI profiles |
| Medium | Finding is strongly suggestive but context can alter the conclusion | Warning in recommended profiles |
| Low | Advisory heuristic or project preference | Info and opt-in profiles only |

### Maturity

```ts
type RuleMaturity =
  | 'experimental'
  | 'preview'
  | 'stable'
  | 'deprecated';
```

Rules must not move directly from implementation to stable.

### Scope

```ts
type RuleScope =
  | 'node'
  | 'file'
  | 'component'
  | 'project'
  | 'workspace';
```

### Fixability

```ts
type Fixability =
  | 'none'
  | 'suggestion'
  | 'safe-fix'
  | 'review-required-fix'
  | 'official-migration';
```

## Rule quality tiers

### Tier A — Semantic CI rules

- High confidence.
- Type-aware, Angular-aware, or project-graph evidence.
- Safe for strict CI profiles after preview validation.
- Must have comprehensive false-positive regression fixtures.

### Tier B — Structural AST rules

- High or medium confidence.
- Based on TypeScript, template, or style AST.
- Suitable for recommended profiles.
- Must not rely on matching source text when structured data is available.

### Tier C — Advisory heuristics

- Medium or low confidence.
- Used when semantic certainty is impractical.
- Default severity is info or the rule remains opt-in.
- Output must state why the finding is heuristic.

### Tier D — External provider rules

- Results originate from Oxlint, Angular ESLint, or another specialist provider.
- NgCompass normalizes provenance, categories, locations, and reporting.
- Duplicate findings are resolved through explicit policies.

## Rule proposal lifecycle

```text
Candidate
  -> Gap validated
  -> Rule RFC
  -> Fixture corpus
  -> Experimental implementation
  -> Preview/shadow release
  -> Accuracy and performance review
  -> Stable release
  -> Maintenance or deprecation
```

### Candidate

The idea is recorded with its Angular domain, risk, examples, likely analysis approach, and known alternatives.

### Gap validation

Before implementation, verify:

- no existing NgCompass rule already covers it;
- no small extension to an existing rule would be better;
- Angular ESLint or Oxlint does not already provide sufficient coverage;
- the rule represents a real defect, risk, or high-value migration;
- the rule is compatible with the supported Angular versions.

### Rule RFC

Each accepted candidate receives a lightweight design record containing:

- problem statement;
- valid and invalid examples;
- expected confidence;
- required capabilities;
- scope;
- Angular version gates;
- severity rationale;
- potential false positives and false negatives;
- fix or migration strategy;
- performance expectations.

### Experimental implementation

The rule is disabled by default or available through an experimental profile.

### Preview release

The rule becomes visible but does not fail standard CI by default. Telemetry-free local validation, issue reports, fixture projects, and manual sampling are used to evaluate it.

### Stable release

The rule meets its quality, documentation, compatibility, and performance gates.

## Standard rule definition

Every rule should provide metadata required for execution and product presentation:

```ts
export interface RuleMetadata {
  id: string;
  title: string;
  summary: string;
  category: RuleCategory;
  domain: AngularDomain;
  tags: string[];
  defaultSeverity: Severity;
  confidence: Confidence;
  analysisKind: AnalysisKind;
  maturity: RuleMaturity;
  scope: RuleScope;
  fixability: Fixability;
  minAngularVersion?: number;
  maxAngularVersion?: number;
  docsUrl: string;
  migrationId?: string;
  owner?: string;
}
```

## Proposed rule roadmap

All rule names below are candidates. The inventory phase must validate that they are not already fully covered by the current registry.

## Wave 0 — Inventory and gap analysis

Before adding new rules:

1. Export every existing rule and its metadata.
2. Map each rule to domain, scope, capabilities, confidence, version, and fixability.
3. Identify duplicate and overlapping rules.
4. Record known false positives and false negatives.
5. Compare against Angular ESLint, Oxlint, Angular official migrations, and competing Angular analyzers.
6. Publish the first generated coverage matrix.

**Deliverable:** Authoritative rule inventory and prioritized gap register.

## Wave 1 — Correctness and reactivity

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `rxjs-no-floating-subscription` | Detect unmanaged subscriptions whose lifecycle is not bounded | Type-aware |
| `rxjs-no-subscribe-in-subscribe` | Detect nested subscription flows | Syntax and type-aware |
| `rxjs-no-ignored-error-channel` | Highlight risky subscription patterns without error handling where relevant | Type-aware, advisory |
| `rxjs-share-replay-safe-config` | Detect unsafe or ambiguous `shareReplay` lifecycle configuration | Type-aware |
| `signal-no-write-in-computed` | Prevent state writes during computed evaluation | Semantic |
| `signal-effect-no-untracked-loop` | Detect effects likely to re-trigger through their own writes | Semantic/project context |
| `signal-no-mutable-container-update` | Detect mutations that bypass signal updates | Semantic |
| `output-no-event-emitter-misuse` | Detect EventEmitter usage outside Angular outputs | Type-aware |
| `lifecycle-no-async-void-hook` | Detect unsafe async lifecycle hooks and unhandled rejections | Type-aware |
| `component-required-input-used-before-init` | Detect required inputs read in unsafe initialization paths | Semantic |
| `template-safe-navigation-consistency` | Detect contradictory null assumptions between class and template | Template and type-aware |
| `inject-no-contextless-call` | Detect `inject()` usage outside valid injection contexts | Semantic |

Priority should go to rules that can achieve high confidence with current engine capabilities.

## Wave 2 — Templates, rendering, and accessibility

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `template-img-alt-required` | Require meaningful `alt` or explicit decorative semantics | Template AST |
| `template-control-label-required` | Detect form controls without accessible labels | Template AST and component context |
| `template-click-keyboard-equivalent` | Detect click interactions without keyboard support | Template AST |
| `template-no-positive-tabindex` | Prevent positive tabindex values | Template AST |
| `template-button-type-required` | Prevent implicit form submission behavior | Template AST |
| `template-no-autofocus` | Flag autofocus accessibility issues | Template AST |
| `template-interactive-role-consistency` | Validate role and interaction combinations | Template AST |
| `template-no-duplicate-id` | Detect duplicate static IDs within a template | Template AST |
| `template-no-unstable-track-expression` | Detect unstable `@for` tracking expressions | Template and semantic analysis |
| `template-defer-trigger-recommended` | Detect ineffective `@defer` usage | Template AST |
| `template-no-allocation-in-loop` | Detect array/object allocation in frequently evaluated loops | Template and type-aware |
| `template-getter-cost-awareness` | Detect expensive getters referenced by templates | Template and type-aware |
| `template-ng-content-control-flow-risk` | Detect projection inside unsupported or misleading control flow | Template AST |
| `template-no-unsafe-inner-html` | Detect unsafe innerHTML binding flows | Template and type-aware |

Accessibility rules should prefer Angular template semantics over raw text matching.

## Wave 3 — Modern Angular APIs and migrations

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `prefer-built-in-control-flow` | Recommend modern control-flow syntax | Template AST and version gate |
| `prefer-signal-input` | Recommend signal inputs where migration is supported | Semantic and migration-aware |
| `prefer-output-function` | Recommend `output()` APIs | Semantic and migration-aware |
| `prefer-signal-query` | Recommend signal-based queries | Semantic and migration-aware |
| `prefer-standalone` | Identify declarations suitable for standalone migration | Project graph |
| `no-explicit-standalone-false` | Detect new explicit non-standalone declarations | Syntax AST and version gate |
| `prefer-provide-http-client` | Recommend provider functions over legacy modules | Project graph |
| `prefer-functional-interceptor` | Recommend functional interceptors where suitable | Type-aware |
| `prefer-functional-guard` | Recommend functional route guards | Type-aware |
| `prefer-lazy-routes` | Detect eagerly loaded route components suitable for lazy loading | Project graph |
| `prefer-zoneless-compatible-patterns` | Detect patterns blocking zoneless adoption | Semantic/project analysis |
| `no-deprecated-angular-api` | Detect version-specific deprecated Angular APIs | Semantic/version catalog |

Whenever Angular provides an official schematic, the rule should link to or expose that migration rather than implementing a competing transformation.

## Wave 4 — SSR, hydration, and platform safety

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `ssr-no-direct-window-access` | Detect unguarded browser-global access | Type-aware and control-flow analysis |
| `ssr-no-direct-document-access` | Prefer the DOCUMENT token and platform-safe access | Type-aware |
| `ssr-no-local-storage-during-render` | Detect storage access during server-rendered paths | Semantic |
| `ssr-platform-guard-required` | Detect browser APIs without a valid platform guard | Control-flow and semantic analysis |
| `hydration-no-random-render-value` | Detect random or time-dependent initial rendering | Semantic and template context |
| `hydration-no-dom-mutation-before-stable` | Detect early DOM mutation likely to cause hydration mismatch | Semantic |
| `hydration-consistent-conditional-rendering` | Detect server/client conditional differences | Project and semantic analysis |
| `ssr-no-request-state-singleton` | Detect request-specific state stored in root singletons | Project/type-aware, preview |
| `prefer-after-next-render` | Recommend platform-safe render callbacks | Type-aware and version-aware |

SSR findings should be enabled only when the workspace actually configures SSR, prerendering, or hydration, unless the rule is explicitly a readiness check.

## Wave 5 — Security

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `security-no-bypass-trust` | Detect sanitizer trust-bypass APIs | Type-aware |
| `security-tainted-inner-html` | Track potentially unsafe values into HTML sinks | Data-flow, preview |
| `security-no-dynamic-script-url` | Detect untrusted dynamic script or resource URLs | Type-aware/data-flow |
| `security-no-hardcoded-client-secret` | Detect likely secrets in client bundles | External provider or conservative heuristic |
| `security-target-blank-rel` | Require safe rel values with `_blank` | Template AST |
| `security-no-unsafe-post-message` | Detect broad origins or missing validation | Type-aware |
| `security-no-sensitive-local-storage` | Detect obvious sensitive tokens written to browser storage | Semantic/heuristic |
| `security-csp-unsafe-pattern` | Detect patterns incompatible with strict CSP | Syntax/template analysis |

Specialist secret scanning should be integrated as an external provider instead of building a weak generic secret scanner inside the Angular rule engine.

## Wave 6 — Performance and change detection

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `prefer-on-push-compatible-state` | Detect state patterns incompatible with efficient change detection | Semantic |
| `no-manual-detect-changes-loop` | Detect repeated or recursive manual change detection | Semantic/control flow |
| `template-no-method-call-hot-path` | Detect costly method calls in frequently evaluated template paths | Template and type-aware |
| `prefer-ng-optimized-image` | Recommend Angular image optimization | Template AST |
| `ng-src-dimensions-required` | Detect layout-shift risk | Template AST |
| `route-preloading-consistency` | Detect contradictory route loading strategy | Project graph |
| `no-eager-large-provider` | Detect expensive providers loaded at application bootstrap | Project graph, preview |
| `no-repeated-pure-computation` | Recommend computed signals for repeated derivations | Semantic |
| `defer-large-component-opportunity` | Identify high-value deferred loading candidates | Project metrics, advisory |
| `bundle-boundary-no-heavy-import` | Detect heavy imports crossing lazy boundaries | Project graph and package metadata |

Performance rules must explain the expected runtime or bundle impact and avoid opinion-only recommendations.

## Wave 7 — Forms, router, HTTP, and DI

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `forms-no-mixed-reactive-template-driven` | Detect incompatible forms paradigms in one form | Template and type-aware |
| `forms-control-name-exists` | Validate formControlName against its form model | Template and semantic analysis |
| `forms-no-untyped-form` | Encourage typed reactive forms | Type-aware |
| `forms-validator-return-contract` | Validate custom validator return behavior | Type-aware |
| `router-no-duplicate-path` | Detect conflicting route paths | Project analysis |
| `router-wildcard-last` | Require wildcard routes after specific routes | Syntax/project analysis |
| `router-no-unreachable-route` | Detect routes shadowed by earlier definitions | Project analysis |
| `http-no-subscribe-in-service` | Detect service APIs that hide unmanaged HTTP subscriptions | Type-aware, advisory |
| `http-interceptor-order-awareness` | Detect ordering-sensitive interceptor registration | Project analysis |
| `di-no-provided-in-any-surprise` | Detect provider scopes with unexpected instance behavior | Semantic/version-aware |
| `di-no-component-heavy-singleton` | Detect inappropriate provider placement | Project graph, advisory |
| `di-no-optional-without-fallback` | Detect unsafe optional injection use | Type-aware/control flow |

## Wave 8 — Architecture, configuration, and testing

Candidate rules:

| Candidate | Purpose | Preferred analysis |
| --- | --- | --- |
| `architecture-no-circular-feature-dependency` | Detect feature dependency cycles | Project graph |
| `architecture-enforce-layer-boundaries` | Enforce configured domain or layer boundaries | Project graph |
| `architecture-no-deep-library-import` | Require public library entry points | Import graph |
| `architecture-no-cross-feature-internal-import` | Prevent imports into another feature's internals | Project graph |
| `architecture-shared-must-be-domain-neutral` | Detect domain code leaking into shared modules | Project graph, configurable |
| `config-typescript-strict` | Require strict TypeScript configuration | Configuration analysis |
| `config-strict-templates` | Require Angular template type checking | Configuration analysis |
| `config-production-source-map-policy` | Detect unsafe or oversized production source-map configuration | Workspace config |
| `config-bundle-budgets-required` | Encourage explicit bundle budgets | Workspace config |
| `testing-component-has-focused-test` | Detect committed focused tests | Syntax AST |
| `testing-no-disabled-test` | Detect unintentionally disabled tests | Syntax AST |
| `testing-no-brittle-private-member-access` | Detect tests coupled to private implementation | Type-aware, advisory |
| `testing-no-testbed-overconfiguration` | Detect unnecessarily heavy TestBed setup | Syntax/project context |

Architecture rules must be configurable because valid boundaries differ between applications, libraries, Nx workspaces, and domain-driven codebases.

## Prioritization model

Each candidate receives a score based on:

| Factor | Weight |
| --- | ---: |
| Correctness, security, or production risk | 30% |
| Frequency in real Angular projects | 20% |
| Confidence achievable with available analysis | 20% |
| Differentiation from existing linters | 15% |
| Remediation or migration value | 10% |
| Implementation and maintenance cost | 5% |

The score guides prioritization but does not replace engineering judgment.

Rules should generally be prioritized in this order:

1. high-impact and high-confidence;
2. high-frequency and high-confidence;
3. migration rules connected to official Angular tooling;
4. cross-file rules that differentiate NgCompass;
5. advisory and heuristic rules;
6. cosmetic rules already covered by general-purpose linters.

## Testing strategy

### Required fixtures per rule

Every rule must include:

- minimum valid case;
- minimum invalid case;
- multiple findings in one file;
- comments and strings containing lookalike syntax;
- aliased imports;
- namespace imports where relevant;
- inline and external templates where relevant;
- supported Angular version boundaries;
- unsupported or legacy version behavior;
- malformed but parseable input;
- previous false-positive regressions;
- fix output when fixable.

### Validation corpus

Maintain a representative corpus containing:

- small standalone Angular application;
- traditional NgModule application;
- Angular CLI monorepo;
- Nx workspace;
- SSR and hydration application;
- signal-heavy modern application;
- large open-source Angular projects;
- intentionally invalid fixture application;
- generated-code examples that must be ignored.

### Differential validation

Where overlap exists, compare results with:

- Angular compiler diagnostics;
- Angular ESLint;
- TypeScript compiler;
- Oxlint;
- official Angular migrations;
- selected competing Angular analysis tools.

Differences should be investigated rather than automatically treated as NgCompass failures.

## Quality gates

A rule cannot become stable unless:

- its gap and value are documented;
- metadata is complete;
- valid and invalid fixtures pass;
- known false-positive patterns are covered;
- Angular version behavior is tested;
- runtime and memory costs are measured;
- documentation includes rationale and remediation;
- default severity is justified;
- fix or migration behavior is verified where applicable;
- diagnostic fingerprints remain deterministic;
- the rule has an owner or maintenance group.

### Accuracy targets

Suggested validation targets:

| Rule tier | Precision target before stable | Default enablement |
| --- | ---: | --- |
| Tier A semantic | At least 98% on the validation corpus and manual sample | Recommended/strict |
| Tier B structural | At least 95% on the validation corpus and manual sample | Recommended or warning |
| Tier C heuristic | Documented limitations; no severe noisy pattern | Info or opt-in |
| Tier D provider | Preserve provider semantics and provenance | Provider-specific profile |

Precision estimates should include the sample size and validation method. They must not be presented as universal guarantees.

### Performance gates

Every rule change must report:

- cold-run delta;
- warm-run delta;
- peak-memory delta;
- parse artifacts required;
- whether TypeChecker is required;
- number of files and nodes visited;
- cacheability.

A single rule should not cause a material global regression without explicit review and documented user value.

## Default profiles

The expanded catalog should be packaged into intentional profiles:

### Recommended

- High-confidence correctness and maintainability rules.
- Suitable for general development.
- New preview rules excluded.

### Strict

- Recommended plus stronger correctness, architecture, and security enforcement.
- Suitable for CI after baseline adoption.

### Modern Angular

- Standalone, signals, control flow, zoneless readiness, and modern providers.
- Version-gated automatically.

### Performance

- Rendering, change detection, bundle boundaries, routes, images, and RxJS.

### SSR

- Platform safety, hydration, render stability, and request isolation.

### Accessibility

- Angular-template-aware accessibility checks.

### Architecture

- Project graph, feature boundaries, layering, and public APIs.
- Requires project-specific configuration.

### Experimental

- Preview semantic analysis and advisory heuristics.
- Never enabled through the standard recommended profile.

## Duplicate and overlap policy

Before adding a rule that overlaps with another provider:

1. Determine whether NgCompass offers stronger Angular context.
2. Decide whether to delegate to the provider or implement natively.
3. Assign canonical ownership of the diagnostic.
4. Normalize categories and severity without hiding provenance.
5. Define deterministic deduplication.
6. Document the difference in behavior.

NgCompass should implement a native rule when it adds material value through:

- Angular template and class correlation;
- TypeChecker information;
- cross-file or project graph context;
- Angular version awareness;
- official migration integration;
- safer auto-fixes.

Otherwise, integration is preferable to duplication.

## Documentation and discoverability

The rule catalog must be generated from rule definitions and show:

- purpose and risk;
- category and domain;
- default severity;
- maturity;
- confidence;
- analysis kind;
- required capabilities;
- Angular version support;
- valid and invalid examples;
- limitations;
- fixability;
- official migration command where applicable;
- related and overlapping rules;
- release history.

CLI commands should support:

```bash
ngcompass rules list
ngcompass rules list --domain ssr
ngcompass rules list --maturity preview
ngcompass rules explain <rule-id>
ngcompass rules coverage
ngcompass rules overlaps
```

## Delivery milestones

### Milestone 1 — Coverage foundation

- Complete rule inventory.
- Add missing metadata.
- Generate coverage matrix.
- Establish rule RFC template.
- Establish fixture and accuracy standards.

### Milestone 2 — Critical gaps

- Deliver the first wave of high-confidence correctness, RxJS, template, accessibility, and security rules.
- Prefer rules that reuse existing parser and engine capabilities.

### Milestone 3 — Modern Angular

- Deliver version-aware modernization and migration rules.
- Connect findings to official Angular schematics.

### Milestone 4 — Differentiating semantic coverage

- Deliver SSR, hydration, cross-file, project-graph, and architecture rules.
- Focus on problems generic linters cannot detect reliably.

### Milestone 5 — Catalog scale and ecosystem

- Expand profiles.
- Add provider integrations.
- Publish rule-authoring documentation and testing utilities.
- Introduce a controlled community contribution path.

### Milestone 6 — Broad trusted coverage

- Progress toward approximately 80 high-quality native rules.
- Progress toward 100 or more total checks only when provider-backed and advisory checks are included transparently.
- Report coverage depth and confidence alongside count.

## Success metrics

The initiative is successful when:

- every Angular domain has an explicit coverage status;
- all rules declare confidence, analysis kind, maturity, scope, version support, and fixability;
- the coverage matrix is generated automatically;
- high-priority gaps have accepted rule RFCs;
- new rules meet accuracy and performance gates;
- false-positive regressions are permanently captured as fixtures;
- rule count increases without material trust or performance degradation;
- the catalog includes stronger semantic and cross-file differentiation;
- official Angular migrations are recommended when appropriate;
- external analyzer overlap is intentional and deduplicated;
- users can select focused profiles instead of enabling an undifferentiated rule set.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Rule count becomes a vanity metric | Publish weighted domain coverage and confidence, not only total count |
| False positives reduce trust | Preview maturity, confidence labels, fixture corpus, and precision gates |
| Analysis becomes too slow | Capability planning, performance budgets, caching, and profile selection |
| Type-aware rules consume excessive memory | Lazy TypeChecker, process isolation, project partitioning, and measured limits |
| Rules duplicate Angular ESLint | Mandatory overlap review and provider integration policy |
| Rules become unmaintained | Ownership metadata, deprecation process, and version tests |
| Documentation drifts | Generate docs and catalog from rule definitions |
| New Angular releases break rules | Compatibility matrix, preview channel, and version-gated CI fixtures |
| Safe fixes introduce behavior changes | Separate safe fixes, review-required fixes, and official migrations |

## Recommended first tickets

1. **Create the authoritative current-rule inventory**
2. **Define rule domain, confidence, maturity, scope, and fixability metadata**
3. **Generate the first coverage matrix**
4. **Create the rule RFC and acceptance checklist**
5. **Create the shared rule fixture harness**
6. **Establish open-source Angular validation projects**
7. **Perform Angular ESLint and Angular Doctor overlap analysis**
8. **Prioritize the first ten high-confidence rule gaps**
9. **Implement the first syntax/template rule wave**
10. **Implement the first semantic/type-aware rule wave**
11. **Add preview maturity and experimental profile support**
12. **Generate rule documentation from metadata**
13. **Add rule-level performance measurements**
14. **Add official migration metadata and reporting**
15. **Publish coverage and rule-quality metrics**

## Definition of done

The initiative is complete when:

- coverage is measured across domains, depth, lifecycle, and Angular versions;
- the current catalog has complete standardized metadata;
- candidate rules follow an explicit proposal and maturity lifecycle;
- the prioritized coverage waves have been delivered or deliberately deferred;
- rules meet documented accuracy and performance thresholds;
- stable rules have fixtures, docs, compatibility tests, and ownership;
- the public catalog is generated automatically;
- default profiles are intentional and version-aware;
- external providers are integrated without hidden duplication;
- NgCompass can demonstrate broad coverage without sacrificing trust.

## Final initiative decision

NgCompass will expand rule coverage through a risk-weighted, confidence-aware program rather than an unstructured rule-count target.

The expansion will prioritize:

1. correctness and production risk;
2. semantic and Angular-aware differentiation;
3. modern Angular migrations;
4. templates, accessibility, SSR, and security;
5. project-wide architecture and performance;
6. transparent integration with specialist analyzers;
7. measurable accuracy, runtime, and memory quality gates.

This approach increases both the breadth and the depth of NgCompass while protecting the trust required for CI adoption.
