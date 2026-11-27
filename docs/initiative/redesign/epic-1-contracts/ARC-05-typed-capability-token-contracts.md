# ARC-05 — Define typed namespaced CapabilityToken and capability registry contracts

| Field | Value |
| --- | --- |
| **Epic** | [Epic 1 — Stable Core Contracts](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-04` |

## Context & Goal

Rules currently receive a wide `RuleContext` and use a closed set of dependency types. Typed namespaced capability tokens (`source.text`, `typescript.ast`, `angular.template.ast`, `angular.type-checker`, etc.) allow rules to declare exact inputs without hardcoding framework names into the kernel.

## Scope & Tasks

- [x] Implement `CapabilityToken<T>`, `defineCapability(id, version)`, and `CapabilityRequirement` (mandatory and optional).
- [x] Define core language capability tokens (`source.text`, `typescript.ast`, `style.ast`).
- [x] Implement a lightweight, instance-based `CapabilityRegistry` (no global singleton) for registering and resolving capability definitions.
- [x] Add unit tests for token uniqueness, version validation, and serialization of capability IDs.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Additive contract only; existing execution paths are untouched.

## Guidelines Compliance (`GUIDELINES.md`)

- Keep kernel framework-neutral: Angular capability tokens must NOT live in core contracts (`architecture-redesign.md`).
- No speculative over-abstraction; keep token implementation concise and zero-overhead at runtime.

## Acceptance Criteria (Definition of Done)

- [x] Typed tokens preserve compile-time artifact types while exposing serializable `id` and `version` strings.
- [x] Unit tests pass; all files ≤300 lines.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

