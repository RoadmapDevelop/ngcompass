# ARC-13 — Replace getGlobalRegistry() with injected RuleRegistry instances

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Remove Global Mutable State](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-10`, `ARC-11` |

## Context & Goal

Audit finding: `packages/rules/src/registry/rule-registry.ts` exports `getGlobalRegistry()`, which is referenced across `adapter.ts`, `register-all.ts`, workers, and CLI commands (`rules.ts`, `ngcompass.ts`).

## Scope & Tasks

- [x] Refactor `RuleRegistry` to be strictly instance-based (`new RuleRegistry(plugins)` / `createBuiltinRuleRegistry()`).
- [x] Pass the `RuleRegistry` instance explicitly from the composition root into `analyze`, `rules`, `baseline`, and worker bootstrap paths.
- [x] Remove `getGlobalRegistry()` and all global convenience wrappers that read a module-level singleton.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- `ngcompass rules` listing, preset resolution, custom plugins, and `ngcompass analyze` output remain 100% identical.

## Guidelines Compliance (`GUIDELINES.md`)

- Construct dependencies in the composition root instead of importing global service instances (`GUIDELINES.md` §5).

## Acceptance Criteria (Definition of Done)

- [x] Grep across `packages/` finds zero references to `getGlobalRegistry`.
- [x] All unit, integration, and golden tests pass.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

