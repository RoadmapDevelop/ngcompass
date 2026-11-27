# ARC-24 — Move persistent disk cache and versioned cache keys behind AnalysisArtifactStore

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Analysis Artifact Store & Infrastructure Ports](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-23` |

## Context & Goal

The engine should not know whether an artifact or result came from memory, disk, or fresh computation. Cache keys must include framework adapter ID/version, parser version, project config hash, capability ID, and source/dependency hashes.

## Scope & Tasks

- [x] Connect `CachedArtifactStore` to `MemoryCache` + persistent `CachePort` (existing disk cache driver).
- [x] Standardize cache key computation to include framework adapter ID & version, parser version, project identity/config hash, capability ID, and content/dependency hash.
- [x] Preserve multi-level short-circuiting (full analysis hit, plan hit, per-task result hit) and strictly keep baseline filtering post-cache.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Warm-run and incremental-run speeds match or beat `ARC-02` baselines.
- Corrupted cache deserialization recovers safely by rebuilding without crashing.
- Baseline results are never written into persistent cache.

## Guidelines Compliance (`GUIDELINES.md`)

- Bump cache schema version constants intentionally if on-disk format changes; document compatibility (`GUIDELINES.md` §8, §11).

## Acceptance Criteria (Definition of Done)

- [x] Warm-run benchmark matches/improves baseline.
- [x] Corrupted cache recovery and baseline-after-cache tests pass.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

