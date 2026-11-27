# ARC-21 — Define FileSystemPort, CachePort, WorkerPort, GitPort + Node & in-memory adapters

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Analysis Artifact Store & Infrastructure Ports](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-20` |

## Context & Goal

Audit finding: `engine`, `planner`, `scanner`, and `reporters` (`code-frame.ts`, `html-reporter.ts`) import `node:fs` directly, and `reporters` imports `CacheInfo` from `@ngcompass/cache`. Per `GUIDELINES.md` §5, real external boundaries belong behind ports and adapters.

## Scope & Tasks

- [x] Define minimal, pragmatic ports at real external boundaries: `FileSystemPort`, `CachePort`, `WorkerPort`, `GitPort`.
- [x] Implement production Node/disk/Git adapters and deterministic in-memory test adapters.
- [x] Refactor `packages/reporters` (`code-frame.ts`, `html-reporter.ts`, `reporter.ts`, `cache.ts`) so reporters receive prepared source snippets and core cache-summary contracts instead of touching `node:fs` or `@ngcompass/cache`.
- [x] Decompose `packages/scanner/src/discovery/scan.ts` (398 LOC) behind `FileSystemPort` & `GitPort` into ≤300-line modules and remove it from the exception manifest.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- File discovery (git + glob + ignore), console code frames, HTML report output, and cache summaries remain 100% identical.

## Guidelines Compliance (`GUIDELINES.md`)

- Create ports ONLY at real external boundaries — no speculative interfaces (`GUIDELINES.md` §1, §5).
- Remove `reporters -> node:fs` and `reporters -> @ngcompass/cache` from `ARC-03` allowlist.

## Acceptance Criteria (Definition of Done)

- [x] Reporters have zero `node:fs` and zero `@ngcompass/cache` imports.
- [x] Scanner and planner can be unit-tested with in-memory `FileSystemPort`/`GitPort` adapters.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

