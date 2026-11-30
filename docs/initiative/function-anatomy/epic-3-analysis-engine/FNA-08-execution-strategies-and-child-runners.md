# FNA-08 — Refactor `src/analysis/strategies/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Analysis Engine](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-07` |

## Context & Goal

Execution strategies (`in-process`, `worker-syntax`, `type-aware-process`, `type-aware-child-runner`, `project`) contain multi-parameter resume/retry loops (up to 8 parameters and 145 lines) mixing process orchestration with chunk bookkeeping.

## Primary Hotspots

- `src/analysis/strategies/type-aware-child-runner.ts` — `executeTypeAwareChunkInChildProcess` (145L)
- `src/analysis/strategies/type-aware-process-strategy.ts` — `runChunkWithResume` (75L, 8 params, nest=4)
- Remaining strategy files exceeding 30L, 3 params, or 2 nesting levels.

## Scope & Tasks

- [ ] Introduce a cohesive `ChunkResumeRequest` / `ChunkExecutionContext` type to replace `runChunkWithResume`'s 8-parameter signature.
- [ ] Separate child-process spawn/IPC wiring from chunk result assembly in `type-aware-child-runner.ts`.
- [ ] Flatten retry/resume branching with guard clauses across all strategy modules.
- [ ] Remove all `src/analysis/strategies/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Worker-pool, child-process resume, timeout/crash recovery, and type-aware diagnostics remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for `src/analysis/strategies/`.
- [ ] Strategy unit/integration tests and type-aware benchmarks pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
