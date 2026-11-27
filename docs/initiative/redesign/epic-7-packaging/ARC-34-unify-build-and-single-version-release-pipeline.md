# ARC-34 — Unify build, smoke validation, and single-version npm release pipeline

| Field | Value |
| --- | --- |
| **Epic** | [Epic 7 — Single-Package Consolidation & Remaining Oversized Files](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-33` |

## Context & Goal

Replace the 11-package manual version-sync release pipeline with one coordinated root `ngcompass` version and release workflow per [folder-structure.md](../folder-structure.md).

## Scope & Tasks

- [x] Update `scripts/validate-packages.mjs`, `scripts/smoke-test.mjs`, `prerelease:check`, and `release:beta` / `release:stable` scripts for single-package publishing.
- [x] Document deprecation / optional temporary re-export window for legacy `@ngcompass/*` packages if any external consumer depended on them.
- [x] Verify tarball contents (`npm pack --dry-run`) include only built `dist/`, bin, types, LICENSE, and README (no leaked sources or tests).

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- `npx ngcompass ...` works identically when installed from packed tarball in an isolated clean temp project.

## Guidelines Compliance (`GUIDELINES.md`)

- Validate public contracts and release compatibility (`GUIDELINES.md` §11, §12).

## Acceptance Criteria (Definition of Done)

- [x] `pnpm build:prod`, `pnpm typecheck`, `pnpm test`, and `pnpm prerelease:check` all pass.
- [x] End-to-end tarball smoke test passes all CLI commands on a sample Angular project.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

