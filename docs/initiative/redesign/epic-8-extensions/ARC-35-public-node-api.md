# ARC-35 — Expose stable programmatic Node API (ngcompass/node)

| Field | Value |
| --- | --- |
| **Epic** | [Epic 8 — Product Extensions (Optional / Post-Core)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P2 |
| **Status** | Todo |
| **Dependencies** | `ARC-34` |

## Context & Goal

With global state removed and explicit composition in place, expose a clean, typed programmatic API for CI scripts, custom runners, and future IDE integrations.

## Scope & Tasks

- [ ] Export typed `createNgCompass`, `analyzeWorkspace`, and contract types from `ngcompass/node`.
- [ ] Support passing custom `RuleDefinition[]`, `Reporter[]`, `FrameworkAdapter[]`, and `AbortSignal`.
- [ ] Add contract tests verifying public API type surface and concurrent usage.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Additive export; CLI uses the exact same application layer underneath.

## Guidelines Compliance (`GUIDELINES.md`)

- Explicit return types and `readonly` public contracts (`GUIDELINES.md` §6, §11).

## Acceptance Criteria (Definition of Done)

- [ ] External consumer smoke test imports `ngcompass/node` and runs analysis programmatically without invoking CLI.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

