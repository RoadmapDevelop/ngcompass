# ARC-32 — Scaffold unified ngcompass package structure and subpath exports

| Field | Value |
| --- | --- |
| **Epic** | [Epic 7 — Single-Package Consolidation & Remaining Oversized Files](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Todo |
| **Dependencies** | `ARC-31` |

## Context & Goal

Per [folder-structure.md](../folder-structure.md) and `architecture-redesign.md`, NgCompass should ship as one root `ngcompass` npm package with clean internal modules (`core`, `analysis`, `languages`, `frameworks/angular`, `rules`, `infrastructure`, `reporters`, `integrations`, `application`, `cli`, `testing`) and curated `package.json` subpath `exports`.

## Scope & Tasks

- [ ] Scaffold the unified root `src/` internal module layout strictly matching [folder-structure.md](../folder-structure.md) (`core`, `analysis`, `languages`, `frameworks/angular`, `rules`, `infrastructure`, `reporters`, `integrations`, `application`, `cli`, `testing`).
- [ ] Define public entry points (`index.ts`) for each internal module and configure root `package.json` `exports` (`.`, `./node`, `./rules`, `./reporters`, `./testing`) and `bin` (`ngcompass`).
- [ ] Update TypeScript (`tsconfig.json`), `tsup.config.ts`, and `vitest.config.ts` to build and test the unified root package cleanly.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- CLI binary name (`ngcompass`) and invocation behavior remain unchanged.

## Guidelines Compliance (`GUIDELINES.md`)

- Follow `GUIDELINES.md` §4 (domain names, single-word dirs where clear, intentional public API barrels only).

## Acceptance Criteria (Definition of Done)

- [ ] Unified package builds (`pnpm build`, `pnpm build:prod`) and typechecks (`pnpm typecheck`) cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

