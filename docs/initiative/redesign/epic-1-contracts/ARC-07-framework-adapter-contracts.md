# ARC-07 — Define FrameworkAdapter and FrameworkDetection contracts

| Field | Value |
| --- | --- |
| **Epic** | [Epic 1 — Stable Core Contracts](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-05`, `ARC-06` |

## Context & Goal

The analysis kernel must remain framework-neutral while treating Angular as its first-party framework adapter (`architecture-redesign.md`).

## Scope & Tasks

- [x] Define `FrameworkAdapter<TProject>`, `FrameworkDetection`, `Workspace`, and `ArtifactProvider` contracts in core.
- [x] Support multi-project workspaces where each detected project carries its own adapter ID, version, and configuration hash for cache namespacing.
- [x] Ensure no universal/lossy template AST is introduced — adapters expose typed namespaced capabilities.
- [x] Add unit tests verifying contract shape and multi-project detection typing.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Additive contract; existing Angular workspace detection continues working unchanged.

## Guidelines Compliance (`GUIDELINES.md`)

- Zero `@angular/*` imports or framework-name conditionals in core (`GUIDELINES.md` §5, `architecture-redesign.md`).
- Avoid speculative interfaces not justified by a real boundary (`GUIDELINES.md` §1).

## Acceptance Criteria (Definition of Done)

- [x] Contracts compile strictly with zero framework dependencies.
- [x] Architecture check (`ARC-03`) confirms core has zero outward imports.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

