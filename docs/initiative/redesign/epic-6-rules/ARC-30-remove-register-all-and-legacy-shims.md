# ARC-30 — Remove register-all.ts and legacy rule compatibility shims

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Migrate All 48 Built-in Rules (Vertical Slice First)](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P1 |
| **Status** | Todo |
| **Dependencies** | `ARC-27`, `ARC-28`, `ARC-29` |

## Context & Goal

Once all 48 rules use `RuleDefinition`, remove the manual `register-all.ts` wiring and temporary Phase 1 compatibility adapters.

## Scope & Tasks

- [ ] Replace manual `packages/rules/src/registry/register-all.ts` with clean domain rule exports composed into `builtinRules` and `angularAdapter.rules()`.
- [ ] Delete legacy `RuleDefinition` compatibility shims introduced in `ARC-06`.
- [ ] Derive presets and `ngcompass rules` CLI listings directly from `RuleDefinition.meta`.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Full golden suite (`ARC-01`) and benchmark suite (`ARC-02`) pass with 100% parity across all 48 rules and all presets.

## Guidelines Compliance (`GUIDELINES.md`)

- Adding a new rule now requires only creating its `RuleDefinition` + tests and exporting it in its domain — never editing engine internals (`GUIDELINES.md` §7).

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy compatibility adapters or `register-all.ts` remain.
- [ ] All 48 rules, presets, and `ngcompass rules` outputs match baseline identically.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

