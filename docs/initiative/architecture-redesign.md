# NgCompass Architecture Redesign Initiative

**Status:** Core single-package migration implemented. This is a record of the architectural direction and remaining work, not a description of a pending `packages/*` migration. For the live topology, commands, and dependency matrix, see [architecture.md](../architecture.md), `tests/architecture/boundary-matrix.ts`, and `package.json`.

## Outcome

NgCompass now ships one npm package, `ngcompass`, with the root API and `./node`, `./rules`, `./reporters`, `./testing`, and `./schematics/*` exports. The corresponding source entrypoints are `src/index.ts`, `src/application/node-api.ts`, `src/rules/index.ts`, `src/reporters/index.ts`, and `src/testing/index.ts`. The legacy `packages/` workspace and `pnpm-workspace.yaml` are retired.

The code is a modular monolith under `src/`. `core` owns stable contracts; `languages` owns parsers and AST traversal; `frameworks/angular` supplies Angular capabilities; `analysis` is framework-neutral planning and execution; `rules` owns built-in definitions and catalogs; `infrastructure` provides external adapters; `application` composes them; `cli` owns commands. `reporters`, `integrations`, and `testing` have constrained dependencies. The exact allowed imports are tested in `tests/architecture/boundary-matrix.ts`, so the matrix there takes precedence over a conceptual arrow diagram.

Rules use `RuleDefinition` and typed `CapabilityToken`s with `requirements.capabilities` and `create(context)`. `RuleRegistry` is created per application instance. Built-in `RuleDefinition`s execute through `src/analysis/execution/definition-executor.ts`; `runSinglePassAnalysis` in `single-pass-engine.ts` serves legacy handlers. The framework-neutral kernel is exercised by `tests/architecture/fake-framework-kernel.spec.ts`.

The composition root lives in `src/application/`. Type-aware analysis runs in an isolated, single-shot child process per chunk; the default is one chunk. Syntax execution may use worker threads. Filesystem and cache access are mediated through the implemented ports/adapters at their actual boundaries. Angular HTML parsing and inline template extraction live in `src/languages/parsers/`.

## Architectural principles

1. Keep rule IDs, CLI behavior, config files, output schemas, and diagnostic ordering compatible unless a change is intentionally versioned.
2. Direct dependencies toward contracts; use the tested module matrix and public module entrypoints.
3. Request only the capabilities a rule uses; share parsing and type-aware work across rules.
4. Construct registries and state per run or application instance rather than via mutable global configuration.
5. Keep analysis deterministic, isolate I/O, and measure parser, worker, cache, and registry hot-path changes.
6. Use ports at real external boundaries; avoid speculative interfaces.

## Verification already in place

- `tests/architecture/dependency-rules.spec.ts`: module boundaries, forbidden imports, cycles, and single-package layout.
- `tests/architecture/structure-rules.spec.ts`: source structure and naming; `dependency-rules.spec.ts` also enforces the 300-line production file limit.
- `tests/architecture/function-anatomy.spec.ts` and `pnpm check:anatomy`: function metrics and exported return types.
- `tests/architecture/fake-framework-kernel.spec.ts`: framework-neutral execution.
- `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm validate:packages`: type, behavior, bundle, and package checks.

## Remaining work

- Complete migration of remaining legacy handler pathways only when diagnostic parity and performance are established.
- Improve rule semantics and shared helpers where current rules rely on heuristics; treat the rule-authoring guide as the target standard, not evidence that every existing rule already meets it.
- Add dedicated formatting and linting scripts and CI steps if the team wants these gates enforced automatically.
- Evaluate any native/Rust backend only after a measured feasibility spike with diagnostic parity; no Rust backend or cross-framework adapter is currently shipped.
- Keep `src/integrations/index.ts` described as a placeholder until integrations are implemented.

A future change is complete when the boundary tests and contract tests pass, output and rule behavior remain compatible or have migration notes, and representative benchmark results accompany hot-path changes. The former phase-by-phase migration plan has been superseded by the completed single-package layout.
