# ARC-25 — Add artifact-level metrics and cache-invalidation mutation tests

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Analysis Artifact Store & Infrastructure Ports](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-24` |

## Context & Goal

Cache invalidation bugs cause silent false negatives or stale diagnostics. `architecture-redesign.md` requires explicit artifact metrics and mutation tests proving invalidation correctness.

## Scope & Tasks

- [x] Emit structured per-capability metrics (hit/miss counts, materialization time, memory/disk source) for diagnostics/debug telemetry.
- [x] Add mutation integration tests verifying cache invalidation when: a `.ts` file changes, an external `.html`/`.scss` template changes, rule options change, Angular version/config changes, or adapter/parser version bumps.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Default stdout/stderr output is unchanged unless debug/verbose metrics are requested.

## Guidelines Compliance (`GUIDELINES.md`)

- Integration tests use isolated temp dirs and real disk I/O (`GUIDELINES.md` §10).

## Acceptance Criteria (Definition of Done)

- [x] All invalidation mutation scenarios reliably invalidate stale artifacts and recompute exact diagnostics.
- [x] Zero stale cache hits across all tested mutation vectors.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

