# Epic 7 — Zero-Debt Lock-In

- **Phase:** Phase 7
- **Status:** Open
- **Estimated Effort:** 0.5–1 dev-day
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Eliminate the legacy debt section of `tests/architecture/function-anatomy-exceptions.json`, audit any remaining permanent exceptions, and lock in strict CI enforcement across all of `src/`.

## Functional Parity Gate

> Full build, typecheck, test, package validation, golden characterization, and benchmark suites pass with zero regressions.

## Exit Criterion

Zero legacy debt entries remain; `pnpm check:anatomy` and `tests/architecture/function-anatomy.spec.ts` enforce the function-anatomy standard strictly in CI.

## Tickets (1)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-22`](./FNA-22-zero-debt-verification-and-strict-ci.md) | Zero-debt verification, permanent-exception review, and strict CI lock-in | `S` | P0 | `FNA-03`–`FNA-21` | Open |

## Epic Verification Checklist

- [ ] `FNA-22` merged and all verification commands pass.
- [ ] Initiative marked Done in [README.md](../README.md).
