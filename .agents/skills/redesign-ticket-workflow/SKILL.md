---
name: redesign-ticket-workflow
description: >-
  Guides the end-to-end execution of any NgCompass Architecture Redesign ticket
  (ARC-01 through ARC-41). Use this skill whenever starting, planning,
  implementing, or closing an ARC ticket from docs/initiative/redesign/.
---

# Redesign Ticket Workflow

Standard operating procedure for executing `ARC-01`–`ARC-41` incrementally with zero unintended behavioral regressions.

## 1. Load Required Context First

Before writing or editing code, read:

1. The target ticket file under `docs/initiative/redesign/epic-*/ARC-XX-*.md`.
2. Its parent `EPIC.md` (for exit criteria and cross-ticket dependencies).
3. `GUIDELINES.md` (single source of truth for code, size, architecture, and PR gates).
4. `docs/initiative/redesign/folder-structure.md` (mandatory target directory layout, module dependency matrix, `src/` vs `tests/` separation, and package mapping).
5. `docs/initiative/redesign/audit.md` (current coupling findings and >300-line manifest).

Verify that every ticket listed in **Dependencies** is complete before starting. If a dependency is incomplete, stop and confirm next steps with the user.

## 2. Scope & Design Check

- Keep the diff tightly scoped to the single `ARC-XX` ticket (one PR-sized concern).
- Confirm whether the ticket requires compatibility shims (Epics 1–6) so all 10 CLI commands and 48 rules continue working seamlessly at every commit.
- Never silently change CLI flags, exit codes, rule IDs, default severities, diagnostic ordering, JSON/SARIF schemas, or `applyBaseline` post-cache ordering.
- Plan file placement and sizes upfront strictly according to `docs/initiative/redesign/folder-structure.md` (target subfolder naming during Epics 1–6, root `src/` consolidation in Epic 7, all tests/fixtures under `tests/`), keeping every new/modified handwritten production `.ts` file ≤300 physical lines.

## 3. Activate Companion Skills as Needed

- Working on snapshots, CLI contracts, baseline-vs-cache invariants, or benchmarks → load `parity-and-characterization`.
- Moving code across packages, extracting adapters/ports, removing globals, or splitting >300-line files → load `boundary-and-di-refactoring`.
- Migrating or authoring built-in rules → load `rule-migration-and-authoring`.
- Before committing or opening a PR → load `pr-quality-gate`.

## 4. Implement Incrementally

1. Make the smallest cohesive change that moves the ticket forward.
2. Run focused tests while iterating:
   ```bash
   pnpm --filter @ngcompass/<pkg> vitest run
   ```
3. Add or update unit, integration, contract, or architecture tests required by the ticket's **Acceptance Criteria**.

## 5. Verify & Close the Ticket

1. Run full workspace checks:
   ```bash
   pnpm build
   pnpm typecheck
   pnpm test
   pnpm validate:packages
   ```
2. Run the golden parity suite (once `ARC-01` exists), benchmarks (if hot paths changed and `ARC-02` exists), and structure/architecture checks (once `ARC-03` exists).
3. Run the `pr-quality-gate` self-audit against `GUIDELINES.md` §14.
4. Update the ticket's checkboxes and `Status` field (and parent `EPIC.md` table status) once all acceptance criteria pass.
5. Commit with a Conventional Commit message matching repository history:
   - `test(parity): ...` / `feat(core): ...` / `refactor(engine): ...` / `docs(redesign): ...`
   - Lowercase imperative subject, concise, no trailing period.
