# CLAUDE.md

This file is the entry point for Claude Code (`claude.ai/code`) working in the **ngcompass** repository.

## Authoritative Engineering Knowledge Base

All coding, architecture, testing, performance, compatibility, and review standards are defined in **[GUIDELINES.md](./GUIDELINES.md)**.

**Required before making any code changes:**

1. Read and follow **[GUIDELINES.md](./GUIDELINES.md)** in full — it is the single source of truth for all handwritten code in this repository.
2. Consult **[docs/initiative/architecture-redesign.md](./docs/initiative/architecture-redesign.md)** and **[docs/initiative/rule-expansion.md](./docs/initiative/rule-expansion.md)** when planning or executing architecture and rule-coverage work.
3. Keep **[AGENTS.md](./AGENTS.md)** and `CLAUDE.md` aligned; do not duplicate or diverge from `GUIDELINES.md`.

## Non-Negotiable Summary (Details in `GUIDELINES.md`)

- **Priority order:** Correctness → compatibility → maintainability → performance.
- **Architecture:** Modular monolith, Clean/Hexagonal Architecture (ports & adapters at real external boundaries), explicit composition root, one-way dependencies toward domain contracts, no circular dependencies, no cross-module internal imports.
- **Size & clarity:** Target ≤300 physical lines per handwritten production source file; routine functions ~5–25 lines; avoid vague `utils`/`helpers`/`common`/`manager` grab-bags; prefer domain names and single-word directories where clear.
- **Rules & determinism:** Rules declare required inputs, share parsed AST/program work, never touch filesystem/console/global state, and emit deterministic diagnostics.
- **Performance & compatibility:** Preserve CLI, JSON, SARIF, config, and rule-ID contracts; verify diagnostic parity and benchmarks for hot-path changes.
- **Quality gates:** Pass formatting, linting, strict typechecking, unit/integration/regression/architecture tests, and the PR checklist in `GUIDELINES.md` §14.

## Workspace Commands

```bash
pnpm build
pnpm typecheck
pnpm test
```
