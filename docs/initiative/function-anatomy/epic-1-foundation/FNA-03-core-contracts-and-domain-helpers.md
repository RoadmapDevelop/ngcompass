# FNA-03 — Refactor `src/core/` domain helpers and memory ports

| Field | Value |
| --- | --- |
| **Epic** | [Epic 1 — Foundation & Leaf Layers](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-02` |

## Context & Goal

`src/core/` has 89 functions across 68 files with 10 >30 lines, 6 >40 lines, 1 >3 params, and 3 >2 nesting levels. Cleaning this layer first ensures every downstream module builds on crisp, idiomatic domain contracts and pure helpers.

## Primary Hotspots

- `src/core/utils/stable-serialize.ts` — `stableSerialize` (82L, nest=4)
- `src/core/ports/memory-ports.ts` — `createMemoryFileSystemPort` (93L factory), `listDirectChildren` (35L, nest=3)
- `src/core/ast/source-location-map.ts` — `generateLocationMap` (55L), `visit` (41L)
- `src/core/capabilities/capability-registry.ts` — `createCapabilityRegistry` (52L)
- `src/core/logger.ts` — `parseNamespaces` (nest=3), `log` (4 params)

## Scope & Tasks

- [ ] Decompose `stableSerialize` into small type-specific pure serializers (primitives, arrays, plain objects) with flat guard clauses.
- [ ] Extract module-private helpers out of `createMemoryFileSystemPort` and `createCapabilityRegistry` so factories only wire state and return port objects.
- [ ] Flatten nesting in `listDirectChildren`, `parseNamespaces`, and `source-location-map.ts`.
- [ ] Group `logger.ts` `log(...)` parameters into a typed log-entry contract if >3 params.
- [ ] Remove all `src/core/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Deterministic serialization (`stableSerialize`), source location offsets, capability registry semantics, and memory port behavior remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/core/` entries remain in the legacy exception manifest.
- [ ] All exported functions have explicit return types and zero `any`.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
