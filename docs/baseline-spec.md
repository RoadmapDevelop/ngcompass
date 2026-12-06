# Baseline and Gradual Adoption

**Status:** Implemented in the single `ngcompass` package. This document describes the current baseline behavior; the original `packages/*` design has been superseded by `src/application/baseline/`.

## Purpose and format

A baseline records counts of existing violations by workspace-relative file path and rule ID. It lets `ngcompass analyze` report new violations while teams reduce existing debt. Counts are independent of severity and source line numbers, so line shifts and severity configuration do not invalidate them.

The default path is `.ngcompass/baseline.json`. The format is versioned and serialized in stable file/rule order:

```json
{
  "version": 1,
  "entries": {
    "src/app/app.component.ts": {
      "template-no-call-expression": 2
    }
  }
}
```

`parseBaseline` rejects malformed data and unsupported versions. `serializeBaseline` retains positive counts and sorts entries. See `src/application/baseline/serialization/format.ts`.

## Analysis lifecycle

The analyzer computes raw results and can restore them from cache. When a baseline is enabled, `applyBaseline({ results, baseline, scope, rootDir })` filters the current results. The pipeline recalculates statistics on the filtered results before checking the failure policy and `maxWarnings`. It saves **raw** results to task and full-analysis caches; a baseline edit does not affect cache keys or store suppressed results.

`BaselineScope` contains the files and rule IDs actually covered by the run. Entries outside that scope are retained and are not incorrectly reported stale when a run uses `--rule` or a partial file selection. Matching and rename reconciliation live under `src/application/baseline/matching/`. Ambiguous rename candidates are returned as `ambiguousFiles`; they are not silently matched.

`BaselineOutcome` exposes `results`, `suppressedCount`, `staleEntries`, `renamed`, `unmatchedFiles`, and `ambiguousFiles`. Console and HTML output can show baseline counts. The JSON and SARIF reporters receive filtered diagnostics but do not serialize separate suppression or stale-count fields.

## CLI and configuration

| Command                     | Current behavior                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------- |
| `ngcompass baseline create` | Cold analysis records current violations; `--force` replaces an existing baseline. |
| `ngcompass baseline update` | Refreshes counts for scanned files and rules; `--rule <id>` preserves other rules. |
| `ngcompass baseline prune`  | Lowers counts to observed results and removes stale file entries.                  |
| `ngcompass baseline show`   | Displays violations currently hidden by the baseline.                              |

Write commands bypass result-cache restoration so baseline data comes from a complete cold analysis. `--path` overrides the baseline file path. `analyze` supports `--baseline [path]` and `--no-baseline`.

`baseline.enabled` defaults to `false`, `baseline.path` to `.ngcompass/baseline.json`, and `baseline.onStale` to `warn` (`ignore`, `warn`, or `error` are accepted). `maxWarnings` defaults to 10 and counts warnings **after** suppression. A missing baseline produces a **warning** in config health; the analyze read path fails when an enabled file cannot be loaded.

## Public implementation contracts

The baseline module is exported through `src/application/baseline/index.ts`. `applyBaseline(input: ApplyBaselineInput): BaselineOutcome` and `mergeIntoBaseline(input: MergeBaselineInput): BaselineFile` are pure matching operations. `saveBaseline(baseline, baselinePath, rootDir)` returns `Promise<Result<string, BaselineError>>`, where the successful value is the absolute written path. `loadBaseline` and `parseBaseline` return typed results rather than throwing for expected file/format failures.

The command entrypoint is `src/cli/commands/baseline.ts`; reporting support is in `src/reporters/reporters/baseline.ts`. Regression tests under `tests/` cover scoped updates, stale handling, rename behavior, cold writes, and cache separation.
