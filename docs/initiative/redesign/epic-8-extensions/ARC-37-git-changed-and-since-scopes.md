# ARC-37 — Add --changed and --since <ref> Git analysis scopes

| Field | Value |
| --- | --- |
| **Epic** | [Epic 8 — Product Extensions (Optional / Post-Core)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P2 |
| **Status** | Todo |
| **Dependencies** | `ARC-34` |

## Context & Goal

Leverage `GitPort` and `docs/changed-files-investigation.md` to support analyzing only modified files or files changed since a Git ref while keeping cache/baseline semantics safe.

## Scope & Tasks

- [ ] Add `--changed` and `--since <ref>` CLI options and application-layer scope filtering via `GitPort`.
- [ ] Handle edge cases: untracked files, renamed files, detached HEAD, non-git directories, and external templates whose parent component changed.
- [ ] Ensure scoped runs never corrupt full-workspace caches or accidentally prune unrelated baseline entries.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Default full-workspace `ngcompass analyze` behavior is completely unchanged.

## Guidelines Compliance (`GUIDELINES.md`)

- All Git interactions stay behind `GitPort` (`GUIDELINES.md` §5); validate CLI inputs at the boundary (`GUIDELINES.md` §6).

## Acceptance Criteria (Definition of Done)

- [ ] Integration tests with real temp Git repos cover `--changed`, `--since`, renames, and template-to-component mapping.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

