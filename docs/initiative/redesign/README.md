# NgCompass Architecture Redesign — Execution Plan (Epics & Tickets)

This directory breaks the **[NgCompass Architecture Redesign Initiative](../architecture-redesign.md)** into executable Epics and PR-sized tickets governed by **[GUIDELINES.md](../../../GUIDELINES.md)**.

- **Target branch:** `poc_archiecture_redesign`
- **Core Redesign Scope (Epics 0–7):** **8 Epics / 34 Tickets** (`ARC-01`–`ARC-34`)
- **With Product Extensions (Epics 0–8):** **9 Epics / 41 Tickets** (`ARC-01`–`ARC-41`)
- **Repository Baseline Audit:** See [audit.md](./audit.md)
- **Canonical Target Folder Structure:** See [folder-structure.md](./folder-structure.md) *(mandatory blueprint for all tickets)*

---

## Non-Negotiable Functional Parity Contract

> **Core requirement:** NgCompass functionality must remain **identical** after the architecture redesign (Epics 0–7).

Every Epic and every PR must preserve:

1. **All 10 CLI commands & flags:** `analyze`, `baseline`, `cache`, `circular`, `complexity`, `config`, `graph`, `init`, `rules`, `visualize`, including exit codes and `stdout` (machine output) vs `stderr` (progress/logs) separation.
2. **All 48 built-in rules:** Identical rule IDs, default severities, presets, options validation, Angular version gating, diagnostic locations, messages, and deterministic fingerprints.
3. **All output & reporter contracts:** Console, JSON, SARIF, HTML, rules, baseline, cache, config, and unit-diagram outputs remain backward-compatible.
4. **Baseline & cache invariants:** `applyBaseline` always executes post-cache; baseline suppressions never enter cache keys or persisted cache entries.
5. **Performance & memory:** Cold, warm, incremental, and type-aware performance and peak memory must remain within measured baseline budgets without trading correctness for speed.
6. **Coding & structure standard:** All new/modified handwritten code follows [GUIDELINES.md](../../../GUIDELINES.md) (≤300 physical lines/file, modular monolith, ports & adapters at real external boundaries, explicit DI, no circular or cross-module internal imports, vertical slice before mass migration) and places files, tests, and module dependencies strictly according to [folder-structure.md](./folder-structure.md).

---

## Epics Overview

| Epic | Tickets | Effort Estimate | Exit Criterion |
| --- | --- | --- | --- |
| [Epic 0 — Characterization, Parity & Safety Net](./epic-0-characterization/EPIC.md) | 3 (`ARC-01`–`ARC-03`) | 3–4 dev-days (1–2 days AI-assisted) | Golden diagnostic/CLI/JSON/SARIF parity suites, cold/warm/memory benchmarks, and automated dependency-cycle + 300-line structure checks run green in CI. |
| [Epic 1 — Stable Core Contracts](./epic-1-contracts/EPIC.md) | 4 (`ARC-04`–`ARC-07`) | 4–5 dev-days (2 days AI-assisted) | Core contracts are defined, tested, and wired through compatibility adapters with 100% golden parity and zero user-visible changes. |
| [Epic 2 — Dependency Direction & First-Party Angular Adapter](./epic-2-boundaries/EPIC.md) | 5 (`ARC-08`–`ARC-12`) | 5–7 dev-days (2–3 days AI-assisted) | The analysis kernel executes a supplied test rule through a fake `FrameworkAdapter` with zero imports from built-in rules or Angular modules, while all real CLI commands pass golden parity. |
| [Epic 3 — Remove Global Mutable State](./epic-3-state/EPIC.md) | 3 (`ARC-13`–`ARC-15`) | 3–4 dev-days (1–2 days AI-assisted) | Zero global mutable execution state remains; two concurrent analyses with different rule sets and configs run in one process with complete isolation. |
| [Epic 4 — Decompose the Execution Orchestrator](./epic-4-orchestrator/EPIC.md) | 5 (`ARC-16`–`ARC-20`) | 6–8 dev-days (3–4 days AI-assisted) | `AnalysisCoordinator` contains workflow coordination only (≤150 lines), every extracted module is ≤300 lines, and golden + benchmark parity holds. |
| [Epic 5 — Analysis Artifact Store & Infrastructure Ports](./epic-5-artifacts/EPIC.md) | 5 (`ARC-21`–`ARC-25`) | 7–10 dev-days (3–5 days AI-assisted) | Every file or project artifact is computed at most once per run, persistent cache invalidation is centralized and mutation-tested, and domain/reporter packages have zero direct `node:fs` or cache-driver coupling. |
| [Epic 6 — Migrate All 48 Built-in Rules (Vertical Slice First)](./epic-6-rules/EPIC.md) | 5 (`ARC-26`–`ARC-30`) | 8–12 dev-days (3–5 days AI-assisted) | All 48 built-in rules run natively on `RuleDefinition` with zero legacy shims, zero manual `register-all.ts`, full valid/invalid/edge fixtures, and 100% golden diagnostic parity. |
| [Epic 7 — Single-Package Consolidation & Remaining Oversized Files](./epic-7-packaging/EPIC.md) | 4 (`ARC-31`–`ARC-34`) | 5–7 dev-days (2–3 days AI-assisted) | Users install one `ngcompass` npm package with one coordinated version, all internal module boundaries and ≤300-line rules pass CI with zero legacy exceptions, and every CLI command/output matches `ARC-01`. |
| [Epic 8 — Product Extensions (Optional / Post-Core)](./epic-8-extensions/EPIC.md) | 7 (`ARC-35`–`ARC-41`) | 10–15 dev-days (4–6 days AI-assisted) | Node API, Markdown/agent reporters, Git changed-files scopes, generated rule docs/schema, migration metadata, and external analyzer integrations ship cleanly via public extension contracts. |

---

## Execution Order & Dependency Flow

```text
Epic 0 (Safety Net & CI Gates)
  └─▶ Epic 1 (Core Contracts + Legacy Shims)
        └─▶ Epic 2 (Dependency Direction + Angular Adapter + Fake Adapter Test)
              └─▶ Epic 3 (Remove Global Mutable State)
                    └─▶ Epic 4 (Decompose 857-LOC Orchestrator)
                          └─▶ Epic 5 (Artifact Store & Infrastructure Ports)
                                └─▶ Epic 6 (Vertical Slice + Migrate All 48 Rules)
                                      └─▶ Epic 7 (Single-Package Consolidation & Final Cleanup)
                                            └─▶ Epic 8 (Optional Post-Core Product Extensions)
```

---

## Related Documents

- [GUIDELINES.md](../../../GUIDELINES.md) — Authoritative engineering & coding standard
- [folder-structure.md](./folder-structure.md) — Canonical target directory layout, dependency matrix, and package mapping
- [architecture-redesign.md](../architecture-redesign.md) — Full architecture redesign RFC
- [rule-expansion.md](../rule-expansion.md) — Follow-on rule coverage expansion initiative
- [audit.md](./audit.md) — Current repository baseline audit

