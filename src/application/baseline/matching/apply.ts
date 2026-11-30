import type { BaselineFile, RuleFailure, RuleResult } from '../../../core/index.js';
import type {
  BaselineOutcome,
  BaselineScope,
  StaleEntry,
} from '../models/index.js';
import { toBaselineKey } from '../paths.js';
import { reconcileRenames } from './reconcile.js';

const PAIR_SEPARATOR = String.fromCharCode(0);

export interface ApplyBaselineInput {
  readonly results: ReadonlyArray<RuleResult>;
  readonly baseline: BaselineFile;
  readonly scope: BaselineScope;
  readonly rootDir: string;
}

interface ApplyState {
  readonly suppressed: Set<RuleFailure>;
  readonly overAllowance: Map<RuleFailure, string>;
  suppressedCount: number;
  readonly staleEntries: StaleEntry[];
}

interface ApplyFileContext {
  readonly scope: BaselineScope;
  readonly failuresByPair: ReadonlyMap<string, RuleFailure[]>;
  readonly state: ApplyState;
}

interface RuleAllowance {
  readonly fileKey: string;
  readonly ruleName: string;
  readonly recorded: number;
}

interface FailureGroupState {
  readonly rootDir: string;
  readonly grouped: Map<string, RuleFailure[]>;
  readonly keyCache: Map<string, string>;
}

export function applyBaseline(input: ApplyBaselineInput): BaselineOutcome {
  const scannedKeys = toScannedKeys(input.scope.files, input.rootDir);
  const reconciled = reconcileRenames(input.baseline, scannedKeys);
  const failuresByPair = groupFailures(input.results, input.rootDir);
  const state = createApplyState();
  const context: ApplyFileContext = { scope: input.scope, failuresByPair, state };

  for (const fileKey of Object.keys(reconciled.entries)) {
    if (!scannedKeys.has(fileKey)) continue;
    applyFileEntries(fileKey, reconciled.entries[fileKey], context);
  }

  const isUnchanged = state.suppressed.size === 0 && state.overAllowance.size === 0;
  return {
    results: isUnchanged
      ? input.results
      : rebuild(input.results, state.suppressed, state.overAllowance),
    suppressedCount: state.suppressedCount,
    staleEntries: state.staleEntries,
    renamed: reconciled.renamed,
    unmatchedFiles: reconciled.unmatchedFiles,
    ambiguousFiles: reconciled.ambiguousFiles,
  };
}

function createApplyState(): ApplyState {
  return {
    suppressed: new Set<RuleFailure>(),
    overAllowance: new Map<RuleFailure, string>(),
    suppressedCount: 0,
    staleEntries: [],
  };
}

function applyFileEntries(
  fileKey: string,
  counts: Readonly<Record<string, number>>,
  context: ApplyFileContext
): void {
  for (const ruleName of Object.keys(counts)) {
    if (!context.scope.rules.has(ruleName)) continue;
    applyRuleAllowance({ fileKey, ruleName, recorded: counts[ruleName] }, context);
  }
}

function applyRuleAllowance(
  allowance: RuleAllowance,
  context: ApplyFileContext
): void {
  const failures =
    context.failuresByPair.get(toPairKey(allowance.fileKey, allowance.ruleName)) ?? [];
  if (failures.length > allowance.recorded) {
    failures.sort(compareFailures);
  }

  const hidden = Math.min(allowance.recorded, failures.length);
  for (let i = 0; i < hidden; i++) {
    context.state.suppressed.add(failures[i]);
  }
  context.state.suppressedCount += hidden;

  if (failures.length > allowance.recorded) {
    recordOverAllowance(failures, allowance.recorded, context.state.overAllowance);
  }
  if (allowance.recorded > failures.length) {
    context.state.staleEntries.push({
      filePath: allowance.fileKey,
      ruleName: allowance.ruleName,
      recorded: allowance.recorded,
      found: failures.length,
    });
  }
}

function recordOverAllowance(
  failures: readonly RuleFailure[],
  recorded: number,
  overAllowance: Map<RuleFailure, string>
): void {
  const note = buildAllowanceNote(recorded, failures.length);
  for (let i = recorded; i < failures.length; i++) {
    overAllowance.set(failures[i], note);
  }
}

function toScannedKeys(
  files: ReadonlySet<string>,
  rootDir: string
): Set<string> {
  const keys = new Set<string>();
  for (const file of files) {
    keys.add(toBaselineKey(file, rootDir));
  }
  return keys;
}

function groupFailures(
  results: ReadonlyArray<RuleResult>,
  rootDir: string
): Map<string, RuleFailure[]> {
  const state: FailureGroupState = {
    rootDir,
    grouped: new Map<string, RuleFailure[]>(),
    keyCache: new Map<string, string>(),
  };

  for (const result of results) {
    addResultFailures(result, state);
  }

  return state.grouped;
}

function addResultFailures(result: RuleResult, state: FailureGroupState): void {
  for (const failure of result.failures) {
    const fileKey = resolveCachedKey(failure.filePath, state.rootDir, state.keyCache);
    const pairKey = toPairKey(fileKey, failure.ruleName);
    const existing = state.grouped.get(pairKey);
    if (existing) existing.push(failure);
    else state.grouped.set(pairKey, [failure]);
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

function rebuild(
  results: ReadonlyArray<RuleResult>,
  suppressed: ReadonlySet<RuleFailure>,
  overAllowance: ReadonlyMap<RuleFailure, string>
): RuleResult[] {
  const rebuilt: RuleResult[] = [];
  for (const result of results) {
    const next = rebuildResult(result, suppressed, overAllowance);
    if (next !== null) rebuilt.push(next);
  }
  return rebuilt;
}

function rebuildResult(
  result: RuleResult,
  suppressed: ReadonlySet<RuleFailure>,
  overAllowance: ReadonlyMap<RuleFailure, string>
): RuleResult | null {
  const kept: RuleFailure[] = [];
  let isChanged = false;

  for (const failure of result.failures) {
    if (suppressed.has(failure)) {
      isChanged = true;
      continue;
    }

    const note = overAllowance.get(failure);
    if (note === undefined) {
      kept.push(failure);
      continue;
    }

    kept.push({ ...failure, message: `${failure.message} ${note}` });
    isChanged = true;
  }

  if (!isChanged) return result;
  return kept.length === 0 ? null : { ...result, failures: kept };
}

function buildAllowanceNote(recorded: number, found: number): string {
  return `This file exceeds its baseline allowance of ${recorded.toLocaleString()} for this rule (found ${found.toLocaleString()}).`;
}

function toPairKey(fileKey: string, ruleName: string): string {
  return `${fileKey}${PAIR_SEPARATOR}${ruleName}`;
}

function compareFailures(a: RuleFailure, b: RuleFailure): number {
  if (a.line !== b.line) return a.line - b.line;
  if (a.column !== b.column) return a.column - b.column;
  return a.message.localeCompare(b.message);
}
