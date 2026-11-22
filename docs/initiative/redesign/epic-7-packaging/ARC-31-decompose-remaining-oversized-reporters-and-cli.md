# ARC-31 — Decompose remaining >300-line reporter and CLI files

| Field | Value |
| --- | --- |
| **Epic** | [Epic 7 — Single-Package Consolidation & Remaining Oversized Files](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Todo |
| **Dependencies** | `ARC-30` |

## Context & Goal

Audit identified 4 remaining oversized files outside engine/planner/rules/scanner: `html-reporter.ts` (1,765 LOC), `console-reporter.ts` (423 LOC), `cli/commands/baseline.ts` (378 LOC), and `cli/commands/complexity.ts` (346 LOC). Cleanly splitting them before package consolidation keeps diffs small and clears the 300-line legacy exception manifest to zero.

## Scope & Tasks

- [ ] Split `html-reporter.ts` (1,765 LOC) into cohesive modules: report data model/view-model builder, template sections, styles/script assets, and reporter entrypoint (all handwritten TS ≤300 lines).
- [ ] Split `console-reporter.ts` (423 LOC) into grouping, diagnostic formatting, summary rendering, and reporter entrypoint.
- [ ] Split `cli/commands/baseline.ts` (378 LOC) and `cli/commands/complexity.ts` (346 LOC) so CLI commands parse args and delegate orchestration cleanly.
- [ ] Remove all 4 files from the `ARC-03` exception manifest (manifest now empty!).

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- HTML, Console, `baseline`, and `complexity` command outputs match `ARC-01` golden fixtures identically.

## Guidelines Compliance (`GUIDELINES.md`)

- Clears 100% of the legacy >300-line backlog (`GUIDELINES.md` §3.1, §12).

## Acceptance Criteria (Definition of Done)

- [ ] Zero handwritten production source files in the repository exceed 300 lines.
- [ ] All golden and contract tests pass.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

