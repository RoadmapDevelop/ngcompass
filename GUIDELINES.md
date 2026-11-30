# ngcompass — Coding Guidelines

**Status:** Active engineering standard  
**Scope:** Handwritten source code in the ngcompass repository  
**Approach:** Clean code, modular monolith, explicit boundaries, pragmatic DDD, ports and adapters, functional analysis rules  
**Priority:** Correctness → compatibility → maintainability → performance  
**Agent references:** This file is the single source of truth for coding and architecture standards in this repository. [AGENTS.md](./AGENTS.md) and [CLAUDE.md](./CLAUDE.md) defer directly to `GUIDELINES.md`.

## 1. Purpose

These guidelines adapt the engineering practices established for athena.ai to **ngcompass**, a high-performance Angular static analysis tool. They are intended to make the codebase easier to understand, test, extend, and review without sacrificing analyzer throughput or stability.

**Core rule:** Prefer the simplest design that preserves clear responsibilities, explicit dependencies, deterministic behavior, and compatibility. Do not introduce abstractions merely to satisfy an architectural pattern.

## 2. Scope and exceptions

- Apply these standards to **new and modified handwritten** TypeScript/JavaScript source code, including CLI, engine, rules, reporters, infrastructure, and public APIs.
- Apply the same principles to handwritten tests; the size thresholds for test fixtures and parameterized cases may be treated flexibly to preserve readability.
- Exclude generated code, third-party code, dependency directories, lockfiles, snapshots, large fixtures, and documentation from source-file line limits. Do not hand-edit generated files.
- Do not rewrite compliant legacy modules just to change their location or formatting. Apply the rules incrementally during feature work and refactors.
- Where a rule conflicts with an important performance or compatibility requirement, document the tradeoff and add a regression test.

## 3. File and function size

### 3.1 Files

- **Target maximum: 300 physical lines** per handwritten production source file, including comments and blank lines, aligned with athena.ai's established limit.
- Treat **300 lines as a review gate**: if a file grows beyond it, first extract a cohesive responsibility, helper, type, or module. Do not split a coherent algorithm artificially to satisfy the count.
- An exception must include a short comment in the PR explaining why splitting would reduce clarity or performance, the alternatives considered, and the reviewer who accepted it. Make exceptions visible and rare.
- Keep public contract files and index/barrel files focused. Avoid large `utils.ts`, `helpers.ts`, `common.ts`, `types.ts`, or `manager.ts` catch-alls.
- Prefer one principal concept per file: one rule, one adapter, one use case, or one cohesive model. Place related minor private helpers alongside it when useful.

### 3.2 Functions and methods

> For a detailed reference on function structure, design principles, categories, metrics, and review checks, see [docs/guides/anatomy-of-a-good-function.md](./docs/guides/anatomy-of-a-good-function.md).

- **Prefer 5–25 lines** for routine functions. **Review functions over ~30–40 lines** for separate responsibilities; these are heuristics, not mechanical limits for parsers or performance-critical algorithms.
- A function should perform one coherent operation at one abstraction level, with clear inputs and outputs.
- Prefer guard clauses and early returns over deeply nested branching. Aim for nesting of two levels or fewer where practical.
- Avoid long parameter lists. Use a named, strongly typed parameter object when arguments represent one concept; do not create generic option bags.
- Keep orchestration functions readable as an ordered series of named steps; isolate intricate parsing, normalization, and formatting logic.
- Avoid unnecessary mutability and hidden side effects; use local mutation only when it improves clarity or measured performance.

### 3.3 Complexity

- Minimize cognitive complexity, not just line counts. Extract concepts, not arbitrary chunks of lines.
- Do not overuse inheritance, decorators, factories, or generic hierarchies. Prefer composition and explicit data flow.
- Avoid boolean parameters that obscure behavior (for example `analyze(file, true)`). Prefer named options or distinct operations.

## 4. Naming and directory structure

- Use **domain/business names**, not vague technical names: `rules`, `analysis`, `diagnostics`, `workspace`, `reporting`, `configuration`, `cache`, `parsing`.
- Prefer **single-word directory names** where natural and unambiguous. Do not sacrifice clarity to force one word.
- Use consistent `kebab-case` for source filenames and `camelCase` for variables/functions; use `PascalCase` for types/classes; use `UPPER_SNAKE_CASE` only for truly constant, module-level values when established by the codebase.
- Name functions as actions (`collectComponents`, `resolveWorkspace`, `formatDiagnostic`), and values as concepts (`ruleRegistry`, `sourceSpan`, `analysisOptions`).
- Avoid abbreviations unless widely understood in the domain (`AST`, `CLI`, `SARIF`).
- Do not encode implementation details into domain names when they are likely to change.
- Avoid `index.ts` barrel exports across architectural boundaries unless they intentionally define a public API.

## 5. Architecture and module boundaries

Use **a modular monolith** with dependency direction pointing toward stable abstractions.

```text
CLI / Public API
      ↓
Application use cases / Analysis orchestration
      ↓
Domain contracts and models
      ↑
Infrastructure adapters (filesystem, Angular parsing, cache)

Rules → Diagnostic contracts
Reporters → Diagnostic contracts
```

- Organize around capabilities: **workspace**, **analysis**, **rules**, **diagnostics**, **reporting**, and **configuration**. The exact folders should evolve from a repository audit; this document does not mandate an immediate restructure.
- Each module owns its internal implementations. Other modules import only intentionally exported contracts or application entry points.
- Domain contracts must not depend on CLI libraries, filesystem APIs, cache backends, reporter implementations, or a specific Angular parser adapter.
- Define **ports** at real external boundaries (filesystem access, Angular AST provider, caching, clock if needed, reporter output). Implement them with **adapters**.
- Construct dependencies in a small **composition root**, instead of importing global service instances throughout the codebase.
- Prevent circular dependencies. Forbid imports into another module's `internal` or equivalent private directory.
- Prefer a small direct call over an interface when no meaningful boundary or alternate behavior exists.
- Do **not** port athena.ai's agent architecture into ngcompass; static analysis should remain deterministic unless a separately validated feature requires LLM behavior.

## 6. TypeScript coding practices

- Keep `strict` TypeScript checks enabled and raise type safety gradually where legacy constraints exist.
- Avoid `any`; use `unknown` for untrusted inputs and narrow it through validation or type guards.
- Prefer discriminated unions for result states and well-defined failure modes.
- Use `readonly` or `Readonly<T>` for domain inputs and public results when appropriate. Do not deep-clone large ASTs just to achieve immutability.
- Avoid unsafe assertions (`as X`, `!`) unless an invariant is established and documented. Do not suppress diagnostics without a narrow rationale.
- Validate inputs at system boundaries: CLI arguments, configuration files, cache persistence, external parser output where applicable, and plugin metadata.
- Prefer explicit return types for public/exported functions and module contracts. Inference is acceptable for local implementation details.
- Do not create broad utility modules or over-generalized generic APIs for a single use case.
- Keep errors informative: identify the failing file, rule, location, or operation without leaking sensitive content.

## 7. Rules engine: extensibility and determinism

> For detailed standards on writing semantic, non-heuristic, robust rules, see [docs/guides/rule-authoring-guidelines.md](./docs/guides/rule-authoring-guidelines.md).

Each analysis rule should:

1. Have a **stable identifier**, clear purpose, metadata, severity policy, and compatibility expectations.
2. Declare the **inputs or facts** it requires so the engine can reuse shared parsing and analysis work.
3. Receive prepared context through an explicit interface rather than reading files, environment variables, or global process state.
4. Produce deterministic, normalized diagnostics for the same source and configuration.
5. Be independently unit-testable with minimal fixtures.
6. Avoid console output, network calls, direct filesystem access, and reporter-specific formatting.
7. Use the shared diagnostic contract for locations, messages, metadata, and optional fixes.

**Illustrative contract — adapt to the existing API instead of replacing it blindly:**

```ts
interface AnalysisRule {
  readonly id: string;
  analyze(context: RuleContext): readonly Diagnostic[];
}
```

- Rule registration should be explicit and discoverable; introducing a new rule should not require editing unrelated engine internals.
- Rule ordering and diagnostic ordering must be stable for repeatable CLI, JSON, and SARIF outputs.
- Share Angular ASTs, TypeScript program instances, symbol information, and computed facts when safe. **Do not parse the same file separately for every rule.**
- Preserve current rule IDs and behavior unless the change is approved, versioned, and accompanied by migration notes.

## 8. Analysis performance requirements

Performance is a product requirement, not an optional optimization.

- Preserve and measure **cold analysis**, **warm/incremental analysis**, peak memory usage, and diagnostic consistency.
- Avoid repeated directory walks, file reads, AST parsing, expensive regular expressions, and unnecessary JSON serialization.
- Cache immutable or safely reusable intermediate analysis results, with explicit invalidation keys and lifecycle rules.
- Keep parser and rule hot paths free of excessive allocation, dynamic dispatch, logging, and abstraction overhead when profiling shows material cost.
- Favor batch operations and bounded concurrency where it provides measurable benefits.
- Make optimized code understandable using focused comments explaining non-obvious invariants and benchmark rationale.
- Require benchmark comparisons for changes to parser integration, traversal, caching, scheduling, registry, or the execution engine.
- **Never trade correctness for faster benchmarks**; compare diagnostics before and after a performance change.
- Establish CI performance budgets from measured repository baselines. Do not treat historical benchmark results as universal hard limits across machines.

## 9. Errors, logging, and recovery

- Distinguish **user/configuration errors**, **rule failures**, and **internal analyzer failures**.
- Report actionable errors with context; avoid silently swallowing exceptions.
- A failed rule should not corrupt unrelated diagnostics. Define whether analysis continues or stops at a documented boundary.
- Do not use exceptions for normal expected control flow.
- Keep debug logs structured and optional; avoid noisy output that breaks CLI use or machine-readable reporters.
- Sanitize file paths, source snippets, and error details when logs may be shared externally.

## 10. Testing strategy

Keep tests separate from production code in clear `tests/` areas or a consistently chosen project convention.

| Test class | Minimum expectations |
| --- | --- |
| Unit | Rule behavior, normalizers, validators, config parsing, stable diagnostics |
| Integration | Angular parsing, workspace discovery, cache invalidation, registry wiring |
| Contract | CLI and programmatic API behavior; JSON/SARIF/HTML schemas where applicable |
| Regression | Fixtures for historical bugs, Angular version edge cases, and false positives |
| Architecture | Forbidden imports, circular dependencies, module boundary rules, file-size checks |
| Performance | Representative cold/warm benchmarks, memory tracking, result parity |

- Each new rule requires positive, negative, and edge-case test fixtures, including supported Angular syntax variants where relevant.
- Test observable behavior rather than private implementation details. Use snapshots selectively; do not accept large snapshots without review.
- Treat a bug fix as incomplete without a regression test that would have caught it.
- Avoid mocking core domain logic. Mock external boundaries only when necessary.
- Add tests for unsafe/untrusted inputs and failure handling.
- Coverage metrics support review but do not replace meaningful assertions.

## 11. Compatibility and public contracts

- Preserve CLI commands, flags, exit codes, configuration formats, documented rule IDs, and programmatic exports unless intentionally versioned.
- Keep JSON and SARIF fields stable. Treat ordering changes, location shifts, and diagnostic message changes as potential consumer-visible differences.
- Use schema validation and golden fixtures for serialized output formats.
- Deprecate intentionally rather than silently breaking consumers; include migration notes and release changes.
- Keep generated artifacts clearly separated from handwritten contracts and implementation.

## 12. Quality gates and tooling

Every PR affecting handwritten code should pass the project's equivalent of:

1. **Formatting** — no unformatted files.
2. **Linting** — no unjustified warnings or blanket disables.
3. **Type checking** — strict project checks pass.
4. **Unit and integration tests** — existing tests pass, with tests for changed behavior.
5. **Architecture checks** — no circular dependencies or forbidden cross-module imports.
6. **Structure checks** — report files exceeding 300 lines; require documented exceptions.
7. **Compatibility checks** — public output and API fixtures remain valid.
8. **Performance checks** — compare representative benchmarks when hot paths change.

Do not use a blanket lint/coverage suppression to make a build green. Scope every exception to the smallest possible location and explain why it is necessary.

### Suggested automated structure policy

- Only scan explicitly enumerated handwritten source directories and extensions (`.ts`, `.tsx`, `.js`, `.mjs`, as applicable).
- Exclude generated directories, dependencies, fixtures, snapshots, and build output.
- Fail newly introduced violations of the **300-line review gate** unless listed in a small, reviewed exception manifest.
- Prevent *new* violations in legacy code first; reduce old violations incrementally instead of blocking the entire modernization.
- Add architecture import checks using the tooling already adopted by the repository; do not add a new dependency without a clear benefit.

## 13. Documentation and comments

- Prefer expressive names, types, and small functions over comments that merely repeat code.
- Document **why** decisions exist, especially parser assumptions, Angular-version limitations, cache invalidation, performance tradeoffs, and contract stability.
- Keep README, rule documentation, configuration examples, and changelog aligned with behavior changes.
- Record significant architectural decisions in a concise ADR or the established architecture initiative document, not several duplicated documentation files.

## 14. Pull request checklist

- [ ] The change has one clear purpose and a focused diff.
- [ ] Files remain at or under the 300-line review target, or justified exceptions are recorded.
- [ ] Functions are cohesive, readable, and not unnecessarily nested (see [docs/guides/anatomy-of-a-good-function.md](./docs/guides/anatomy-of-a-good-function.md)).
- [ ] Naming is clear; no vague new modules or unrelated helpers.
- [ ] Dependencies respect module boundaries; no circular imports.
- [ ] New rules follow the common contracts and do not duplicate parsing or I/O.
- [ ] New logic has meaningful positive, negative, and regression tests.
- [ ] CLI, JSON, SARIF, and public contracts remain compatible or changes are explicitly versioned.
- [ ] Performance-sensitive changes include benchmark evidence and diagnostic parity checks.
- [ ] Errors are actionable; no hidden failures or broad suppressions.
- [ ] Generated code and third-party files are unaffected unless intentionally required.
- [ ] Documentation is updated where observable behavior or architecture changed.

## 15. Adoption plan

1. **Baseline the repository:** inventory module boundaries, oversized files, circular imports, existing tests, CLI contracts, and cold/warm benchmarks.
2. **Enable non-disruptive checks:** formatting, lint, typecheck, source-size reporting, and architecture import analysis.
3. **Migrate one vertical slice:** choose one representative Angular rule, its shared analysis inputs, diagnostic contract, and reporter output.
4. **Enforce the new-code standard:** block new structure or boundary violations while maintaining a documented legacy backlog.
5. **Refactor incrementally:** prioritize changes with high coupling, repeated parsing, brittle tests, or measurable maintenance costs.
6. **Verify each step:** preserve behavior and performance before moving to more modules.

---

**Definition of done:** A change is complete when it is correct, understandable, properly scoped, tested, compatible with existing users, and does not introduce avoidable performance regressions.
