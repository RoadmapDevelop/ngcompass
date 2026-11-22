# ARC-07 — Define FrameworkAdapter and FrameworkDetection contracts

| Field | Value |
| --- | --- |
| **Epic** | [Epic 1 — Stable Core Contracts](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-05`, `ARC-06` |

## Context & Goal

The analysis kernel must remain framework-neutral while treating Angular as its first-party framework adapter (`architecture-redesign.md`).

## Scope & Tasks

- [ ] Define `FrameworkAdapter<TProject>`, `FrameworkDetection`, `Workspace`, and `ArtifactProvider` contracts in core.
- [ ] Support multi-project workspaces where each detected project carries its own adapter ID, version, and configuration hash for cache namespacing.
- [ ] Ensure no universal/lossy template AST is introduced — adapters expose typed namespaced capabilities.
- [ ] Add unit tests verifying contract shape and multi-project detection typing.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Additive contract; existing Angular workspace detection continues working unchanged.

## Guidelines Compliance (`GUIDELINES.md`)

- Zero `@angular/*` imports or framework-name conditionals in core (`GUIDELINES.md` §5, `architecture-redesign.md`).
- Avoid speculative interfaces not justified by a real boundary (`GUIDELINES.md` §1).

## Acceptance Criteria (Definition of Done)

- [ ] Contracts compile strictly with zero framework dependencies.
- [ ] Architecture check (`ARC-03`) confirms core has zero outward imports.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

