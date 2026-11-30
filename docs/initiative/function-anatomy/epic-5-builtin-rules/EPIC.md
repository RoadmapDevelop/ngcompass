# Epic 5 — Built-in Rules (`rules`)

- **Phase:** Phase 5
- **Status:** Open
- **Estimated Effort:** 4–5 dev-days
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [docs/guides/rule-authoring-guidelines.md](../../../guides/rule-authoring-guidelines.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Refactor all flagged functions across `src/rules/` (135 files, 292 functions, 54 >30L, 31 >40L, 28 >2 nesting) while co-enforcing [docs/guides/rule-authoring-guidelines.md](../../../guides/rule-authoring-guidelines.md) (flat `create(context)` pipelines, extracted pure domain helpers, zero O(N²) loops, zero copy-pasted AST primitives).

## Functional Parity Gate

> Every rule ticket must preserve 1:1 golden diagnostic parity (rule ID, location, severity, message, fingerprint) across all 48 built-in rules.

## Exit Criterion

Zero legacy debt entries remain in `tests/architecture/function-anatomy-exceptions.json` for `src/rules/`.

## Tickets (4)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-15`](./FNA-15-rule-resolution-and-inspection-primitives.md) | Refactor `src/rules/resolution/`, `registry/`, `presets/`, and `inspection/` | `M` | P1 | `FNA-02` | Open |
| [`FNA-16`](./FNA-16-angular-syntax-lifecycle-and-reactivity-rules.md) | Refactor Angular syntax, lifecycle, DI, and reactivity rules | `M` | P1 | `FNA-15` | Open |
| [`FNA-17`](./FNA-17-angular-template-style-and-ssr-rules.md) | Refactor Angular template, style, and SSR rules | `M` | P1 | `FNA-15` | Open |
| [`FNA-18`](./FNA-18-type-aware-project-and-shared-rules.md) | Refactor type-aware, project-level, and shared rules | `M` | P1 | `FNA-15` | Open |

## Epic Verification Checklist

- [ ] All 4 child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] All `src/rules/` entries removed from legacy manifest.
- [ ] 100% golden diagnostic parity confirmed across all 48 rules.
- [ ] Epic Exit Criterion verified.
