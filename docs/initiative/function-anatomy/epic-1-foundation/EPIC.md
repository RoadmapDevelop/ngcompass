# Epic 1 — Foundation & Leaf Layers (`core`, `languages`, `testing`)

- **Phase:** Phase 1
- **Status:** Open
- **Estimated Effort:** 1–2 dev-days
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Apply function-anatomy standards to the lowest-risk, most foundational modules (`src/core/`, `src/languages/`, `src/testing/`), establishing clean patterns for factory decomposition, guard clauses, and hot-path-safe AST traversal before tackling larger engines.

## Functional Parity Gate

> All unit, integration, architecture, and golden characterization tests pass identically. Parser/visitor hot paths (`src/languages/`) show zero measurable performance regression.

## Exit Criterion

Zero legacy debt entries remain in `tests/architecture/function-anatomy-exceptions.json` for `src/core/`, `src/languages/`, and `src/testing/`.

## Tickets (2)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-03`](./FNA-03-core-contracts-and-domain-helpers.md) | Refactor `src/core/` domain helpers and memory ports | `S` | P1 | `FNA-02` | Open |
| [`FNA-04`](./FNA-04-language-parsers-and-test-harness.md) | Refactor `src/languages/` and `src/testing/` | `S` | P1 | `FNA-02` | Open |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] All `src/core/`, `src/languages/`, and `src/testing/` entries removed from legacy manifest.
- [ ] Parser/visitor benchmark parity verified.
- [ ] Epic Exit Criterion verified.
