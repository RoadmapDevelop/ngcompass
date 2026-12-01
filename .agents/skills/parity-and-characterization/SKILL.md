---
name: parity-and-characterization
description: >-
  Establishes and verifies behavioral parity, deterministic golden snapshots,
  CLI contract tests, baseline-vs-cache invariants, and performance/memory
  benchmarks. Use whenever validating zero regression, updating golden
  characterization fixtures, or benchmarking hot-path changes.
---

# Parity & Characterization

Protects NgCompass's non-negotiable functional parity, CLI contract, and performance guarantees across all changes.

## 1. Functional Parity Invariants

Every change must preserve:

1. **All 10 CLI commands & flags:** `analyze`, `baseline`, `cache`, `circular`, `complexity`, `config`, `graph`, `init`, `rules`, `visualize`.
2. **Stream & exit-code contracts:**
   - `stdout` carries machine-readable output (JSON, SARIF, reports) with zero progress/log noise.
   - `stderr` carries progress, warnings, and operational diagnostics.
   - Exit codes stay identical across clean, warning, error, baseline-suppressed, and invalid-config runs.
3. **All built-in rules:** Identical rule IDs, default severities, presets, Angular version gating, locations, messages, deterministic ordering, and fingerprints unless intentionally changed in a scoped, versioned release.
4. **Baseline-vs-cache invariant:** `applyBaseline` runs **strictly after** cache reads/writes. Baseline suppressions must never enter cache keys or persisted cache entries.

## 2. Deterministic Golden Fixtures & Snapshots

When authoring characterization fixtures under `tests/contract/` or `tests/regression/`:

- Normalize all absolute paths to POSIX-style workspace-relative tokens (e.g., `<WORKSPACE>/src/app/app.component.ts`) so snapshots pass identically on Windows, Linux, and macOS.
- Normalize non-deterministic fields (timestamps, durations, absolute URIs, cache directory paths, tool version strings where appropriate) in a dedicated small normalizer helper (≤300 lines).
- Isolate temporary workspaces with unique directories under `os.tmpdir()` and clean them up in `afterEach`/`afterAll`.
- Test real CLI invocations and real I/O rather than mocking NgCompass-owned internals.
- Capture normalized snapshots for:
  - Diagnostic tuples (`ruleId`, `severity`, `file`, `line`, `column`, `message`, `fingerprint`, and ordering)
  - JSON output schema & fields
  - SARIF 2.1.0 output schema & fields
  - HTML report embedded data payload

## 3. Handling Golden Diffs

- **Never blindly regenerate golden snapshots** to make a failing test pass.
- Inspect every diff:
  - If a diagnostic count, rule ID, location, ordering, fingerprint, schema field, or exit code changed unexpectedly → **treat it as a regression and fix the code**.
  - Only update a golden snapshot when the change is explicitly scoped, approved, and versioned (e.g., intentional rule or schema additions).

## 4. Performance & Memory Verification

When modifying parsing, traversal, caching, planning, workers, registry, or orchestration:

1. Run the benchmark suite and compare against the committed baseline:
   ```bash
   pnpm benchmark
   pnpm benchmark:compare
   ```
2. Inspect cold run, warm/cached run, type-aware run, and peak RSS/heap memory on representative fixtures before and after the change.
3. Verify diagnostic output is byte-for-byte / fingerprint-identical alongside the benchmark run — never trade correctness for speed.
4. Document measured numbers and any tradeoff in the PR summary.
