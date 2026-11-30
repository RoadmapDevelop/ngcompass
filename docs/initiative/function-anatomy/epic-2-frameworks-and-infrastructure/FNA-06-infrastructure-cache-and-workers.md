# FNA-06 — Refactor `src/infrastructure/` cache drivers and worker ports

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Frameworks & Infrastructure Adapters](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-02` |

## Context & Goal

`src/infrastructure/` has 142 functions across 26 files with 19 >30L, 14 >40L, and 1 >2 nesting. Most length violations are monolithic closure factories (81–208 lines) mixing read queries, write commands, serialization, and error recovery inside one function body.

## Primary Hotspots

- `src/infrastructure/cache/caches/result-cache.ts` — `createResultCache` (208L factory), `hasMany` (nest=3)
- `src/infrastructure/cache/drivers/atomic.ts` — `createAtomicDriver` (112L factory)
- `src/infrastructure/cache/drivers/json-file.ts` — `createJsonFileDriver` (110L factory)
- `src/infrastructure/cache/drivers/packed.ts` — `createPackedFileDriver` (88L factory)
- `src/infrastructure/cache/runtime/context.ts` — `createCacheContext` (81L factory)
- `src/infrastructure/workers/node-worker-port.ts` — `run` (66L), inline worker callback (58L)

## Scope & Tasks

- [ ] Decompose cache factories (`result-cache.ts`, `atomic.ts`, `json-file.ts`, `packed.ts`, `context.ts`) by extracting cohesive module-private query/command functions and keeping the factory as a thin assembly function.
- [ ] Flatten `hasMany` nesting and separate worker lifecycle wiring from message handling in `node-worker-port.ts`.
- [ ] Preserve explicit cache error handling and schema-version checks without swallowing errors.
- [ ] Remove all `src/infrastructure/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Cache key hashes, serialized formats, atomic write guarantees, invalidation behavior, and worker execution remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/infrastructure/` entries remain in the legacy exception manifest.
- [ ] Cache invalidation, concurrency, and worker tests pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
