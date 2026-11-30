# Epic 4 — Application Layer (`application`)

- **Phase:** Phase 4
- **Status:** Done
- **Estimated Effort:** 2–3 dev-days
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Refactor the application orchestration layer (`src/application/`: 71 files, 217 functions, 42 >30L, 24 >40L, 23 >3 params, 17 >2 nesting) so use-case orchestrators read as clear, ordered sequences of named steps with cohesive typed input contracts.

## Functional Parity Gate

> All use cases (`analyze`, `baseline`, `cache`, `circular`, `complexity`, `config`, `graph`, `init`, `rules`, `visualize`) and post-cache baseline invariants remain 100% identical.

## Exit Criterion

Zero legacy debt entries remain in `tests/architecture/function-anatomy-exceptions.json` for `src/application/`.

## Tickets (3)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-12`](./FNA-12-analyze-and-rule-use-cases.md) | Refactor `src/application/use-cases/analyze/` and rule/init/cache use cases | `M` | P1 | `FNA-10` | Done |
| [`FNA-13`](./FNA-13-baseline-and-configuration-use-cases.md) | Refactor `src/application/baseline/` and `src/application/configuration/` | `M` | P1 | `FNA-02` | Done |
| [`FNA-14`](./FNA-14-graph-complexity-and-worker-use-cases.md) | Refactor `composition/`, `workers/`, and remaining use cases | `S` | P1 | `FNA-02` | Done |

## Epic Verification Checklist

- [x] All 3 child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [x] All `src/application/` entries removed from legacy manifest.
- [x] `applyBaseline` post-cache invariant verified.
- [x] Epic Exit Criterion verified.
