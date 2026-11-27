# Epic 2 — Dependency Direction & First-Party Angular Adapter

- **Phase:** Phase 2
- **Status:** In Progress
- **Estimated Effort:** 5–7 dev-days (2–3 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Enforce strict one-way dependencies: extract Angular-specific modeling and parsing behind `angularAdapter`, make CLI the explicit composition root, and sever the runtime coupling between `engine` and `@ngcompass/rules`.

## Functional Parity Gate

> All 10 CLI commands, 48 rules, workers, and reporters produce identical outputs to the `ARC-01` baseline.

## Exit Criterion

The analysis kernel executes a supplied test rule through a fake `FrameworkAdapter` with zero imports from built-in rules or Angular modules, while all real CLI commands pass golden parity.

## Tickets (5)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-08`](./ARC-08-extract-angular-workspace-and-project-adapter.md) | Extract Angular workspace detection and project model behind angularAdapter | `M` | P0 | `ARC-07` | Done |
| [`ARC-09`](./ARC-09-extract-angular-template-and-semantic-providers.md) | Extract Angular template AST and type-checker providers behind angularAdapter | `M` | P0 | `ARC-08` | Todo |
| [`ARC-10`](./ARC-10-cli-composition-root.md) | Build explicit CLI composition root (createNgCompass) | `M` | P0 | `ARC-06`, `ARC-08`, `ARC-09` | Todo |
| [`ARC-11`](./ARC-11-decouple-engine-and-rules-workers.md) | Sever engine-to-rules runtime worker coupling and move workers out of rules | `M` | P0 | `ARC-10` | Todo |
| [`ARC-12`](./ARC-12-fake-framework-adapter-architecture-test.md) | End-to-end fake FrameworkAdapter architecture test | `S` | P0 | `ARC-11` | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

