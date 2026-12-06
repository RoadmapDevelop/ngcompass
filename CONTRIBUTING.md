# Contributing to ngcompass

Thanks for helping improve ngcompass. This is a public open-source project and
a performance-sensitive Angular static analyzer, so contributions should be
respectful, focused, well tested, and careful about module boundaries.

This guide covers the human workflow for opening issues and pull requests. For a
deeper architecture reference, read [docs/architecture.md](docs/architecture.md).

## Contribution Rules

By contributing to this project, you agree to follow these rules:

- Be respectful and constructive in issues, pull requests, and reviews.
- Keep contributions focused on one bug, feature, rule, or documentation topic.
- Open an issue before starting large features, public API changes, cache/schema
  changes, release changes, or architecture changes.
- Do not submit unrelated refactors, formatting-only churn, generated files, or
  dependency changes in the same PR as a feature or bug fix.
- Do not add new runtime dependencies unless the PR explains why a built-in or
  existing dependency cannot solve the problem.
- Add or update tests for behavior changes.
- Run the relevant checks before requesting review.
- Respect the project license. Contributions are accepted under the license in
  [LICENSE](LICENSE).

## Project Scope

ngcompass analyzes Angular projects without running them. It reads TypeScript,
Angular templates, styles, and project configuration, then reports architecture,
performance, SSR, security, reactivity, and code-quality issues.

The main analysis pipeline is:

```text
load config -> discover files -> resolve rules -> build execution plan -> run analysis -> emit reports
```

Please keep changes aligned with that flow. Avoid moving responsibilities between
modules unless the change is intentionally architectural and has been discussed
first.

## Getting Started

Requirements:

- Node.js `^20.19.0` or `>=22.12.0`
- pnpm `>=8.0.0`
- Git

Install dependencies:

```bash
pnpm install
```

Useful commands:

```bash
pnpm build              # build the package
pnpm build:prod         # production build used before publish
pnpm test               # run all tests
pnpm typecheck          # type-check the codebase
pnpm check:anatomy      # verify function anatomy rules
pnpm prerelease:check   # smoke test and package validation
pnpm validate:packages  # verify package manifest and exports
```

Run a focused test:

```bash
pnpm vitest run tests/architecture
pnpm vitest run tests/unit/rules/
```

## Repository Map

ngcompass is a single-package modular monolith (`ngcompass`). Production source
code lives under `src/` in 11 modules:

| Module                   | Responsibility                                                           |
| ------------------------ | ------------------------------------------------------------------------ |
| `src/core`               | Shared domain contracts, diagnostic types, ports, and rule primitives    |
| `src/languages`          | TypeScript, Angular HTML template, and CSS/SCSS parsing                  |
| `src/frameworks/angular` | Angular metadata extraction, project model, and framework adapter        |
| `src/infrastructure`     | Filesystem, Git discovery, memory/disk cache, and runtime adapters       |
| `src/analysis`           | Execution planning, incremental filtering, AST traversal, and scheduling |
| `src/rules`              | Built-in Angular and shared rules, presets, catalog, and registry        |
| `src/reporters`          | Console, JSON, SARIF, HTML, UI, and unit diagram rendering               |
| `src/integrations`       | External tool and ecosystem integrations                                 |
| `src/application`        | Composition root, configuration loading, use cases, and worker pool      |
| `src/cli`                | CLI binary, command parsing, command handlers, and process exit policy   |
| `src/testing`            | In-memory ports, fake framework adapter, and rule execution harness      |

Tests are organized under `tests/`:

| Directory            | Purpose                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `tests/unit`         | Fast unit tests mirroring `src/` modules and rules                       |
| `tests/integration`  | Real I/O tests for scanning, caching, planning, and analysis pipelines   |
| `tests/contract`     | CLI, JSON, SARIF, config, and public export contract tests               |
| `tests/regression`   | Golden snapshot and behavioral parity regression tests                   |
| `tests/architecture` | Automated dependency, structure, and function-anatomy guardrails         |
| `tests/performance`  | Benchmarks and performance baselines                                     |
| `tests/fixtures`     | Shared Angular and TypeScript test fixtures                              |

When in doubt, place the change where the responsibility already lives. Prefer
small changes within one module over cross-module refactors.

### Internal Module Structure

Each module exposes a small public interface through its `index.ts` and groups
its implementation by capability. Use behavior-oriented folders such as
`execution`, `loading`, `resource-discovery`, and `formatting`. Add a capability
folder only when at least two files share that responsibility; otherwise keep
the file at the module root. Avoid catch-all `utils`, `helpers`, `common`, and
`manager` folders for new code.

Keep capability-private types next to their implementation. Place tests under
`tests/` matching the suite and capability structure of the source they exercise.

## Contribution Workflow

1. Open an issue first for large features, public API changes, cache format
   changes, or architecture changes.
2. Keep pull requests focused on one concern.
3. Match existing code style and module patterns before adding new abstractions.
4. Include tests for behavior changes and regression fixes.
5. Run the smallest relevant test command while developing, then run broader
   checks before asking for review.
6. Do not include unrelated formatting, generated files, or opportunistic
   refactors.

Good PR descriptions include:

- What changed
- Why it changed
- Tests run
- Any cache, schema, reporter output, or CLI compatibility impact

For CLI output, diagnostics, reporter changes, or config behavior, include a
short before/after example when it helps reviewers.

## Review and Merge Policy

Pull requests are reviewed by project maintainers and code owners. At least one
approval from a code owner is required before a pull request can be merged.

The current repository code owners are defined in [.github/CODEOWNERS](.github/CODEOWNERS).
Final merge access is controlled by the repository owner and GitHub branch
protection settings.

Maintainers may ask contributors to split large PRs, add tests, update
documentation, or discuss architectural changes in an issue before review
continues.

## Architecture Rules

ngcompass is a single-package modular monolith whose boundaries, file structure,
and function anatomy are enforced automatically by `tests/architecture/`:

- `tests/architecture/dependency-rules.spec.ts` — module dependency matrix,
  circular-dependency checks, forbidden `fs`/`console`/`@angular/*` imports, and
  deep-import bans.
- `tests/architecture/structure-rules.spec.ts` — file-size limits (≤300 lines)
  and naming/directory hygiene.
- `tests/architecture/function-anatomy.spec.ts` — function length, nesting, and
  complexity rules (also runnable via `pnpm check:anatomy`).

Dependencies follow the allowed matrix in `tests/architecture/boundary-matrix.ts`. `core` has no internal dependencies; `languages` depends on `core`; Angular framework code depends on `languages` and `core`; `analysis` is framework-neutral; `application` composes analysis, rules, adapters, and reporters. `cli` depends on application and its public support modules. Consult the matrix for every allowed edge.

Important boundaries:

- `core` must not import from any other internal module, filesystem APIs, or
  `@angular/*`.
- Filesystem and Angular import restrictions vary by module; consult the `forbidFs` and `forbidAngular` lists in `tests/architecture/boundary-matrix.ts`, which also include `testing` and root entrypoints where appropriate. Rules must not perform filesystem or console I/O.
- `analysis` must not import concrete built-in rules (`rules`), `frameworks/angular`,
  or `infrastructure`.
- `rules` may import only from `core`, `languages`, and `frameworks/angular`.
- `reporters` and `integrations` may import only from `core`.
- `application` is the composition root that wires adapters, rules, reporters,
  and infrastructure together.
- CLI commands and the existing application exit use case (`src/application/use-cases/exit.ts`) handle process termination.
- Cross-module imports must go through a module's public `index.ts` (no deep
  cross-module imports and no circular dependencies).
- Legacy `@ngcompass/*` workspace specifiers are forbidden.

## Coding Standards

ngcompass uses strict TypeScript, ESM, and Node16 module resolution.

Follow these rules:

- Do not use `any`.
- Prefer `unknown` with a type guard when a value needs runtime narrowing.
- Avoid `as` casts except `as const` or narrowing from `unknown` after a runtime
  check.
- Prefer `interface` for object shapes and `type` for unions or utilities.
- Mark fields and arrays `readonly` when they are not mutated.
- Exported functions must have explicit return types.
- ESM imports in source files must include `.js` extensions.
- Use typed `Result<T>` objects for expected domain failures.
- Throw only for programmer errors, broken invariants, or unrecoverable startup
  failures.
- Do not swallow errors silently.
- Avoid `try`/`catch` around code that cannot throw.

Keep functions small and purposeful. If a function is becoming hard to scan, split
it by responsibility rather than hiding logic behind a vague helper.

## Performance Expectations

The engine and rules run across large Angular codebases, so hot-path changes need
extra care.

In rule handlers, planner loops, and AST traversal callbacks:

- Avoid unnecessary allocations.
- Avoid `Object.keys`, `Object.values`, and `Object.entries` in hot loops.
- Hoist regexes and constants to module scope.
- Prefer `Map` for keyed string lookups.
- Use classical `for` loops in hot paths.
- Do not call `JSON.parse` or `JSON.stringify`.
- Make bounded caches evict.

Make performance choices clear through names and extracted functions. Add focused comments when they explain a non-obvious invariant or measured tradeoff.

## Adding or Changing Rules

To add a built-in rule:

1. Create a self-contained rule directory at
   `src/rules/{angular,shared}/<category>/<rule-name>/` containing:
   - `rule.ts` — `defineRule(...)` with `meta`, `requirements`, and `create(context)`
   - `index.ts` — export the rule definition
2. Export the rule from its category `index.ts` and register it in
   `src/rules/catalog.ts`.
3. Declare preset membership in `rule.meta.presets`; preset builders derive the catalogs from rule metadata.
4. Add tests under `tests/` that cover enabled behavior and important
   anti-heuristic non-matches (using `runRuleInMemory` from `ngcompass/testing`
   where appropriate).

Rules must be stateless, pure (no filesystem, `console`, or global mutable
state), allocation-minimal, and deterministic.

## Cache and Compatibility

Cache keys and serialized formats are part of ngcompass behavior.

Bump the relevant cache or plan schema version when changing:

- `RuleResult` shape
- Planner task shape
- Task ID inputs
- Serialized cache payloads
- Full-analysis cache semantics

Document the compatibility impact in the PR description.

## Testing

Prefer tests that exercise public behavior over implementation details.

Guidelines:

- Use `runRuleInMemory` or real creation contexts for `RuleDefinition` tests.
- Do not mock types owned by this repo unless there is no practical alternative.
- Integration tests should use real I/O for scanner, cache, planner, and engine
  behavior.
- Isolate temp directories with unique paths under `os.tmpdir()`.
- Keep one behavior per `it()` block.
- Do not lower coverage thresholds.

Before opening a PR, run the focused tests for your change and at least:

```bash
pnpm typecheck
pnpm test
pnpm check:anatomy
```

For release-sensitive changes, also run:

```bash
pnpm prerelease:check
```

## Documentation

New source files must include a concise `@fileoverview` JSDoc block.

Add JSDoc for exported symbols, including parameters, return values, and examples
for non-obvious APIs. Also document internal helpers when they encode cache
behavior, parser behavior, file discovery, import resolution, worker
orchestration, or other analyzer mechanics.

Use names and extracted functions to communicate intent. Keep comments focused on the reason behind a non-obvious decision; remove stale TODOs.

## Release and Versioning Notes

The root `ngcompass` package (`"private": false`) is the single published npm
package. Releases and version bumps are managed with Changesets
(`pnpm changeset`, `pnpm version-packages`, `pnpm release:beta`, and
`pnpm release:stable`) and verified with `pnpm prerelease:check` and
`pnpm validate:packages`. Do not manually publish from a feature branch.

Add a changeset only when a user-facing change to `ngcompass` needs to be
released. When unsure, ask in the PR.

## License

By contributing, you agree that your contribution is provided under this
project's license: MIT. See [LICENSE](LICENSE).
