# ARC-22 — Implement AnalysisArtifactStore with lazy materialization and deduplication

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Analysis Artifact Store & Infrastructure Ports](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Todo |
| **Dependencies** | `ARC-21` |

## Context & Goal

Parsed ASTs, source texts, template ASTs, and project graphs should be materialized lazily on demand, computed at most once per run, and tracked with content hashes and dependency edges.

## Scope & Tasks

- [ ] Implement `AnalysisArtifactStore` (`get<T>(capability, subject)`, `has(capability, subject)`) and `Artifact<T>` (`key`, `contentHash`, `value`, `dependencies`, `createdAt`).
- [ ] Support run-local deduplication (including concurrent in-flight request coalescing) and explicit dependency tracking.
- [ ] Expose artifact lifecycle disposal at the end of an `AnalysisSession` to bound peak memory.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- No duplicate parsing per file within a run; peak memory does not exceed `ARC-02` baseline.

## Guidelines Compliance (`GUIDELINES.md`)

- Do not deep-clone large ASTs (`GUIDELINES.md` §6).
- Avoid excessive allocation or abstraction overhead on hot paths (`GUIDELINES.md` §8).

## Acceptance Criteria (Definition of Done)

- [ ] Unit tests prove concurrent requests for the same `(capability, subject)` invoke the provider exactly once.
- [ ] Dependency graph tracking records transitive artifact dependencies accurately.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

