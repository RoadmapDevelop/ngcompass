# ARC-09 — Extract Angular template AST and type-checker providers behind angularAdapter

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Dependency Direction & First-Party Angular Adapter](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-08` |

## Context & Goal

Angular template parsing, Angular type indexing, and TypeScript/Angular program creation must be exposed as typed namespaced capabilities (`angular.template.ast`, `angular.type-checker`, `angular.project`) owned by `angularAdapter` rather than hardcoded in the engine.

## Scope & Tasks

- [x] Define Angular-namespaced `CapabilityToken`s (`angular.template.ast`, `angular.type-checker`, `angular.project`, `angular.component-graph`) inside the Angular adapter module.
- [x] Wrap existing Angular HTML parser (`@ngcompass/ast`) and type-aware context (`packages/engine/src/context/type-aware-context.ts`, `angular-type-index.ts`) as `ArtifactProvider`s exposed by `angularAdapter.createArtifactProviders()`.
- [x] Keep TypeScript/JavaScript/CSS generic language parsing separate from Angular-specific providers.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Template AST nodes, source spans, and type-checker results are 100% identical to current implementation.
- Cold and warm benchmark runs show no material regression against `ARC-02`.

## Guidelines Compliance (`GUIDELINES.md`)

- Never invent a lossy universal template AST (`architecture-redesign.md`).
- Do not parse the same file separately for every rule (`GUIDELINES.md` §7).

## Acceptance Criteria (Definition of Done)

- [x] All template, SSR, reactivity, security, and type-aware rules receive identical parsed inputs through Angular capability providers.
- [x] Golden parity (`ARC-01`) and benchmark parity (`ARC-02`) pass.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

