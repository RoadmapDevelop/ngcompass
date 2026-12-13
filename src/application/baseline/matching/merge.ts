import type { BaselineFile, RuleResult } from '../../../core/index.js';
import type { BaselineScope, PruneOutcome } from '../models/index.js';
import { toBaselineKey } from '../paths.js';
import { BASELINE_VERSION } from '../serialization/format.js';
import { reconcileRenames } from './reconcile.js';

export interface MergeBaselineInput {
  readonly existing: BaselineFile;
  readonly results: ReadonlyArray<RuleResult>;
  readonly scope: BaselineScope;
  readonly rootDir: string;
}

interface FileEntryUpdate {
  readonly found: ReadonlyMap<string, number> | undefined;
  readonly rules: ReadonlySet<string>;
}

interface FailureCountState {
  readonly rootDir: string;
  readonly counts: Map<string, Map<string, number>>;
  readonly keyCache: Map<string, string>;
}

export function mergeIntoBaseline(input: MergeBaselineInput): BaselineFile {
  const counts = countFailures(input.results, input.rootDir);
  const entries = copyEntries(input.existing);

  for (const file of input.scope.files) {
    const fileKey = toBaselineKey(file, input.rootDir);
    updateFileEntry(entries, fileKey, {
      found: counts.get(fileKey),
      rules: input.scope.rules,
    });
  }

  return { version: BASELINE_VERSION, entries };
}

export function pruneBaseline(input: MergeBaselineInput): PruneOutcome {
  const scannedKeys = new Set<string>();
  for (const file of input.scope.files) {
    scannedKeys.add(toBaselineKey(file, input.rootDir));
  }

  const reconciled = reconcileRenames(input.existing, scannedKeys);
  const baseline = mergeIntoBaseline({
    existing: { version: BASELINE_VERSION, entries: reconciled.entries },
    results: input.results,
    scope: input.scope,
    rootDir: input.rootDir,
  });

  const removedFiles = [
    ...reconciled.unmatchedFiles,
    ...reconciled.ambiguousFiles,
  ].sort();

  return { baseline, renamed: reconciled.renamed, removedFiles };
}

function updateFileEntry(
  entries: Record<string, Record<string, number>>,
  fileKey: string,
  update: FileEntryUpdate
): void {
  for (const ruleName of update.rules) {
    applyRuleCount(entries, fileKey, {
      ruleName,
      count: update.found?.get(ruleName) ?? 0,
    });
  }

  const updated = entries[fileKey];
  if (updated && Object.keys(updated).length === 0) {
    delete entries[fileKey];
  }
}

function applyRuleCount(
  entries: Record<string, Record<string, number>>,
  fileKey: string,
  change: { readonly ruleName: string; readonly count: number }
): void {
  const current = entries[fileKey];
  if (change.count > 0) {
    if (current) current[change.ruleName] = change.count;
    else entries[fileKey] = { [change.ruleName]: change.count };
    return;
  }

  if (current) delete current[change.ruleName];
}

function countFailures(
  results: ReadonlyArray<RuleResult>,
  rootDir: string
): Map<string, Map<string, number>> {
  const state: FailureCountState = {
    rootDir,
    counts: new Map<string, Map<string, number>>(),
    keyCache: new Map<string, string>(),
  };

  for (const result of results) {
    accumulateResultFailures(result, state);
  }

  return state.counts;
}

function accumulateResultFailures(
  result: RuleResult,
  state: FailureCountState
): void {
  for (const failure of result.failures) {
    const fileKey = resolveCachedKey(failure.filePath, state.rootDir, state.keyCache);
    const perRule = getOrCreateRuleCounts(state.counts, fileKey);
    perRule.set(failure.ruleName, (perRule.get(failure.ruleName) ?? 0) + 1);
  }
}

function resolveCachedKey(
  filePath: string,
  rootDir: string,
  keyCache: Map<string, string>
): string {
  const cached = keyCache.get(filePath);
  if (cached !== undefined) return cached;
  const key = toBaselineKey(filePath, rootDir);
  keyCache.set(filePath, key);
  return key;
}

function getOrCreateRuleCounts(
  counts: Map<string, Map<string, number>>,
  fileKey: string
): Map<string, number> {
  const existing = counts.get(fileKey);
  if (existing) return existing;
  const created = new Map<string, number>();
  counts.set(fileKey, created);
  return created;
}

function copyEntries(
  baseline: BaselineFile
): Record<string, Record<string, number>> {
  const entries: Record<string, Record<string, number>> = {};
  for (const fileKey of Object.keys(baseline.entries)) {
    entries[fileKey] = { ...baseline.entries[fileKey] };
  }
  return entries;
}
