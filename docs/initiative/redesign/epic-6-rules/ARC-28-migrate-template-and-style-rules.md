# ARC-28 — Migrate Angular template and style rules to RuleDefinition

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Migrate All 48 Built-in Rules (Vertical Slice First)](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-26` |

## Context & Goal

Migrate all template and style-inspecting rules to declare `angular.template.ast` / `style.ast` capabilities explicitly.

## Scope & Tasks

- [x] Migrate all `template` rules and any style-checking rules under `rules/angular/` to `RuleDefinition`.
- [x] Inline each rule’s recommendation and docs metadata into its definition.
- [x] Add inline + external template and edge-case fixtures where missing.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Identical diagnostics and source spans for both inline and external templates/stylesheets.

## Guidelines Compliance (`GUIDELINES.md`)

- Rules consume prepared `angular.template.ast` / `style.ast` artifacts; zero direct file reads (`GUIDELINES.md` §7).

## Acceptance Criteria (Definition of Done)

- [x] All template/style rules pass unit, fixture, and golden (`ARC-01`) parity checks.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

