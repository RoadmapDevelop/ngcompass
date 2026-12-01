# NgCompass Function Anatomy Initiative — Execution Plan (Epics & Tickets)

This directory breaks the **Function Anatomy Initiative** into executable Epics and PR-sized tickets governed by **[docs/guides/anatomy-of-a-good-function.md](../../guides/anatomy-of-a-good-function.md)** and **[GUIDELINES.md](../../../GUIDELINES.md)** (§3.2, §3.3, §14).

- **Status:** Complete (Zero Legacy Debt · Zero Permanent Exceptions)
- **Scope:** All handwritten production TypeScript functions and methods under `src/` (**538 files / 2,084 functions**, down from **339 → 0** gated violations)
- **Structure:** **8 Epics / 22 Tickets** (`FNA-01`–`FNA-22`)
- **Baseline Audit:** See [audit.md](./audit.md)
- **Workspace Skills:** [.agents/skills/anatomy-of-a-good-function/SKILL.md](../../../.agents/skills/anatomy-of-a-good-function/SKILL.md) · [.agents/skills/rule-authoring-guidelines/SKILL.md](../../../.agents/skills/rule-authoring-guidelines/SKILL.md)

---

## Non-Negotiable Parity & Craftsmanship Contract

> **Core requirement:** Observable NgCompass behavior and hot-path performance must remain **identical** throughout this initiative.

Every Epic and every PR must preserve:

1. **Zero behavioral drift:** All CLI commands, flags, exit codes, rule diagnostics, JSON/SARIF/HTML/console outputs, and golden characterization suites remain 100% green.
2. **No artificial fragmentation:** Never split a coherent 25–30 line function into fragmented 3-line stubs just to hit a number. Extract *concepts* and distinct responsibilities (pure vs. query vs. command vs. orchestration).
3. **Factory & template awareness:** For large closure factories (`createResultCache`, `createCachedArtifactStore`, `createAngularTypeIndex`), extract cohesive module-private functions rather than burying 100+ lines inside nested closures. For declarative builders or HTML/script templates, decompose logical sections or record an explicit, reviewed exception.
4. **Hot-path performance parity:** Any ticket touching `analysis/`, `frameworks/`, `languages/`, or `rules/` must avoid adding unnecessary allocations or abstraction overhead and verify performance parity.
5. **Shrinking legacy manifest:** Every ticket removes its completed files from the legacy exception manifest (`tests/architecture/function-anatomy-exceptions.json`) so progress is mechanically tracked in CI.

---

## Target Function Metrics

From [docs/guides/anatomy-of-a-good-function.md](../../guides/anatomy-of-a-good-function.md) & [GUIDELINES.md](../../../GUIDELINES.md) §3.2:

| Metric | Preferred Target | CI Ratchet Gate |
| --- | --- | --- |
| Function length | 5–20 lines (routine 5–25) | Review/gate >40 lines |
| Parameters | 0–3 | Gate >3 parameters |
| Nesting depth | 0–2 levels | Gate >2 levels |
| Cyclomatic complexity | 1–5 | Gate >10 (target ≤5) |
| Responsibilities | One cohesive responsibility | Verified in review |
| Abstraction levels | One per function | Verified in review |
| Exported return types | Explicit | Gate on exported functions |

---

## Epics Overview

| Epic | Tickets | Status | Baseline Hotspots (>30L / >40L / >3p / >2n) | Exit Criterion |
| --- | --- | :---: | --- | --- |
| [Epic 0 — Automated Audit, Ratchet & Exception Policy](./epic-0-audit-and-ratchet/EPIC.md) | 2 (`FNA-01`–`FNA-02`) | Done | Tooling & CI | AST audit script, baseline manifest, and ratchet CI gate block new function-anatomy regressions. |
| [Epic 1 — Foundation & Leaf Layers](./epic-1-foundation/EPIC.md) | 2 (`FNA-03`–`FNA-04`) | Done | `core`, `languages`, `testing` (17 / 8 / 3 / 4) | Foundation modules have zero unreviewed violations; parser hot paths remain benchmark-neutral. |
| [Epic 2 — Frameworks & Infrastructure Adapters](./epic-2-frameworks-and-infrastructure/EPIC.md) | 2 (`FNA-05`–`FNA-06`) | Done | `frameworks`, `infrastructure` (33 / 24 / 4 / 7) | Angular adapter and cache/worker drivers separate pure/query/command logic with flat control flow. |
| [Epic 3 — Analysis Engine](./epic-3-analysis-engine/EPIC.md) | 5 (`FNA-07`–`FNA-11`) | Done | `analysis` (98 / 68 / 61 / 50) | Engine, strategies, artifact stores, coordinator, and graph analyzers pass with zero unreviewed violations and verified benchmark parity. |
| [Epic 4 — Application Layer](./epic-4-application-layer/EPIC.md) | 3 (`FNA-12`–`FNA-14`) | Done | `application` (42 / 24 / 23 / 17) | Use-case orchestrators read as flat named steps with strongly typed input objects (no 8–13 param signatures). |
| [Epic 5 — Built-in Rules](./epic-5-builtin-rules/EPIC.md) | 4 (`FNA-15`–`FNA-18`) | Done | `rules` (54 / 31 / 2 / 28) | All rules and inspection helpers comply with both function-anatomy and rule-authoring guidelines with 100% golden parity. |
| [Epic 6 — Reporters & CLI](./epic-6-reporters-and-cli/EPIC.md) | 3 (`FNA-19`–`FNA-21`) | Done | `reporters`, `cli` (40 / 26 / 7 / 4) | Reporters separate data preparation from rendering; CLI command handlers remain thin orchestration shells. |
| [Epic 7 — Zero-Debt Lock-In](./epic-7-lockin/EPIC.md) | 1 (`FNA-22`) | Done | Full `src/` | Legacy debt manifest cleared (0 legacy debt, 0 permanent exceptions); strict CI gate active across all of `src/`. |

---

## Execution Order & Dependency Flow

```text
Epic 0 (AST Audit Script + Ratchet CI Gate + Baseline Manifest)
  └─▶ Epic 1 (Foundation: core, languages, testing)
        ├─▶ Epic 2 (Frameworks & Infrastructure)
        │     └─▶ Epic 3 (Analysis Engine — 5 vertical slices + benchmarks)
        │           └─▶ Epic 4 (Application Use Cases)
        ├─▶ Epic 5 (Built-in Rules — can run in parallel after Epic 1/2)
        └─▶ Epic 6 (Reporters & CLI — can run in parallel after Epic 4)
              └─▶ Epic 7 (Zero-Debt Verification & Strict CI Lock-In)
```

---

## Related Documents

- [docs/guides/anatomy-of-a-good-function.md](../../guides/anatomy-of-a-good-function.md) — Authoritative function design guide
- [docs/guides/rule-authoring-guidelines.md](../../guides/rule-authoring-guidelines.md) — Semantic rule-authoring guide (co-enforced in Epic 5)
- [GUIDELINES.md](../../../GUIDELINES.md) — Repository coding & architecture standard
- [audit.md](./audit.md) — Measured baseline audit of `src/`
