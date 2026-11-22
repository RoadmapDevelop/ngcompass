# ARC-11 — Sever engine-to-rules runtime worker coupling and move workers out of rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Dependency Direction & First-Party Angular Adapter](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-10` |

## Context & Goal

Audit finding: `packages/engine/src/execution/orchestrator.ts` (L835) and `worker-pool.ts` (L219) dynamically resolve worker scripts inside `@ngcompass/rules`, while `packages/rules/src/execution/execution-worker.ts` and `type-aware-worker.ts` import `@ngcompass/planner` and `node:fs`. This creates an implicit runtime circular dependency.

## Scope & Tasks

- [ ] Move worker entrypoints/execution mechanics into the analysis/engine execution layer (or inject worker script/factory from the composition root).
- [ ] Remove all `@ngcompass/rules` string/path resolution from `orchestrator.ts` and `worker-pool.ts`.
- [ ] Remove `@ngcompass/planner` dependency from `packages/rules/package.json` and all imports in `packages/rules/src/`.
- [ ] Move rule module loading (`packages/rules/src/resolution/loader.ts` using `node:fs/promises`) behind an application/infrastructure adapter so `rules` has zero filesystem access.
- [ ] Tighten `ARC-03` forbidden-import allowlist to permanently ban `engine -> rules` and `rules -> planner|fs`.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Worker-pool parallel syntax execution and chunked type-aware execution produce identical diagnostics and exit codes.
- Cold and warm worker throughput matches `ARC-02` baseline.

## Guidelines Compliance (`GUIDELINES.md`)

- Directly resolves the highest-severity dependency violations from `audit.md` and `GUIDELINES.md` §5 & §7.

## Acceptance Criteria (Definition of Done)

- [ ] `@ngcompass/rules` has zero imports from `@ngcompass/planner`, `@ngcompass/cli`, or `node:fs`.
- [ ] `@ngcompass/engine` has zero static or dynamic references to `@ngcompass/rules`.
- [ ] All unit, integration, golden (`ARC-01`), and benchmark (`ARC-02`) checks pass.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

