# Epic 2 — Frameworks & Infrastructure Adapters (`frameworks`, `infrastructure`)

- **Phase:** Phase 2
- **Status:** Done
- **Estimated Effort:** 2–3 dev-days
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Refactor the Angular framework adapter (`src/frameworks/`) and infrastructure adapters (`src/infrastructure/`), separating pure graph/semantic builders from I/O commands and decomposing monolithic cache/worker factories.

## Functional Parity Gate

> Angular project graphs, `AngularTypeIndex` semantic queries, persistent cache invalidation, and worker pool execution behave identically with zero benchmark regressions.

## Exit Criterion

Zero legacy debt entries remain in `tests/architecture/function-anatomy-exceptions.json` for `src/frameworks/` and `src/infrastructure/`.

## Tickets (2)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-05`](./FNA-05-angular-framework-adapter-and-semantics.md) | Refactor `src/frameworks/angular/` graph builders and semantics | `M` | P1 | `FNA-02` | Done |
| [`FNA-06`](./FNA-06-infrastructure-cache-and-workers.md) | Refactor `src/infrastructure/` cache drivers and worker ports | `M` | P1 | `FNA-02` | Done |

## Epic Verification Checklist

- [x] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [x] All `src/frameworks/` and `src/infrastructure/` entries removed from legacy manifest.
- [x] Type-aware analysis and warm-cache benchmarks verified.
- [x] Epic Exit Criterion verified.
