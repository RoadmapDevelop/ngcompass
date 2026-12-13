# CLAUDE.md

This file is the entry point for AI coding agents working in the **ngcompass** repository.

## Authoritative Engineering Knowledge Base

All coding, architecture, testing, performance, compatibility, and review standards are defined in **[GUIDELINES.md](./GUIDELINES.md)**.

**Required before making any code changes:**

1. Read and follow **[GUIDELINES.md](./GUIDELINES.md)** in full — it is the single source of truth for all handwritten code in this repository.
2. Consult **[docs/initiative/architecture-redesign.md](./docs/initiative/architecture-redesign.md)** and **[docs/initiative/rule-expansion.md](./docs/initiative/rule-expansion.md)** when planning or executing architecture and rule-coverage work.
3. Keep **[AGENTS.md](./AGENTS.md)** and **[CLAUDE.md](./CLAUDE.md)** aligned; do not duplicate or diverge from `GUIDELINES.md`.

## Non-Negotiable Summary (Details in `GUIDELINES.md`)

- **Priority order:** Correctness → compatibility → maintainability → performance.
- **Architecture:** Modular monolith, Clean/Hexagonal Architecture (ports & adapters at real external boundaries), explicit composition root, one-way dependencies toward domain contracts, no circular dependencies, no cross-module internal imports.
- **Size & clarity:** Target ≤300 physical lines per handwritten production source file; routine functions ~5–25 lines; avoid vague `utils`/`helpers`/`common`/`manager` grab-bags; prefer domain names and single-word directories where clear.
- **Rules & determinism:** Rules declare required inputs, share parsed AST/program work, never touch filesystem/console/global state, and emit deterministic diagnostics.
- **Performance & compatibility:** Preserve CLI, JSON, SARIF, config, and rule-ID contracts; verify diagnostic parity and benchmarks for hot-path changes.
- **Quality gates:** Pass strict typechecking, unit/integration/regression/architecture tests, function anatomy, build, and package validation. Check formatting with Prettier; formatting and linting are not yet CI gates. Follow `GUIDELINES.md` §14.

## Workspace Skills

Repository-local agent skills live in `.agents/skills/`:

- **[anatomy-of-a-good-function](./.agents/skills/anatomy-of-a-good-function/SKILL.md)** — Function structure, principles, metrics, categories, and review checklist ([docs/guides/anatomy-of-a-good-function.md](./docs/guides/anatomy-of-a-good-function.md)).
- **[rule-authoring-guidelines](./.agents/skills/rule-authoring-guidelines/SKILL.md)** — Semantic, non-heuristic rule authoring, evidence hierarchy, and anti-heuristic testing ([docs/guides/rule-authoring-guidelines.md](./docs/guides/rule-authoring-guidelines.md)).
- **[rule-migration-and-authoring](./.agents/skills/rule-migration-and-authoring/SKILL.md)** — Authoring and maintaining self-contained `RuleDefinition` modules with typed capabilities.
- **[boundary-and-di-refactoring](./.agents/skills/boundary-and-di-refactoring/SKILL.md)** — Modular-monolith boundaries, DI, and 300-line file decomposition.
- **[parity-and-characterization](./.agents/skills/parity-and-characterization/SKILL.md)** — Golden snapshots, CLI contracts, and performance benchmarks.
- **[pr-quality-gate](./.agents/skills/pr-quality-gate/SKILL.md)** — Pre-commit and pre-PR self-audit against `GUIDELINES.md` §14.

## Workspace Commands

```bash
pnpm build
pnpm typecheck
pnpm test
pnpm check:anatomy
pnpm validate:packages
```
