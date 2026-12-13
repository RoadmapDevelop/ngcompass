import {
  type CacheContext,
  type AnalysisResult,
  debug,
  type ParseError,
  type RuleFailure,
  type RuleResult,
} from '../../core/index.js';
import type { Task } from '../planning/index.js';

import { calculateStats } from '../analysis/analysis-stats.js';

export interface StageTiming {
  readonly stage: string;
  readonly durationMs: number;
}

export interface DiagnosticAggregationInput {
  readonly executedResults: ReadonlyArray<RuleResult>;
  readonly skippedResults: ReadonlyArray<RuleResult>;
  readonly parseErrors?: ReadonlyArray<ParseError>;
  readonly totalTasks: number;
  readonly startTime: number;
  readonly stageTimings?: ReadonlyArray<StageTiming>;
}

export interface AggregatedAnalysisOutput {
  readonly analysisResult: AnalysisResult;
  readonly stageTimings: ReadonlyArray<StageTiming>;
}

export interface DiagnosticAggregator {
  validatePrecomputed(value: unknown): AnalysisResult | undefined;
  retrieveSkippedResults(
    skippedTasks: ReadonlyArray<Task>,
    cachedResults: ReadonlyMap<string, unknown> | undefined,
    cache?: CacheContext
  ): Promise<RuleResult[]>;
  aggregate(input: DiagnosticAggregationInput): AggregatedAnalysisOutput;
}

function isRuleFailure(value: unknown): value is RuleFailure {
  if (!value || typeof value !== 'object') return false;
  const failure = value as Record<string, unknown>;
  return (
    typeof failure['filePath'] === 'string' &&
    typeof failure['line'] === 'number' &&
    typeof failure['column'] === 'number' &&
    typeof failure['severity'] === 'string'
  );
}

export function isRuleResult(value: unknown): value is RuleResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v['ruleName'] !== 'string') return false;
  if (!Array.isArray(v['failures'])) return false;
  return (v['failures'] as unknown[]).every(isRuleFailure);
}

function isValidAnalysisStats(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const stats = value as Record<string, unknown>;
  return (
    typeof stats['totalFiles'] === 'number' &&
    typeof stats['totalErrors'] === 'number' &&
    typeof stats['totalWarnings'] === 'number' &&
    typeof stats['duration'] === 'number'
  );
}

export function isValidAnalysisResult(value: unknown): value is AnalysisResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    Array.isArray(v['results']) &&
    Array.isArray(v['parseErrors']) &&
    isValidAnalysisStats(v['stats'])
  );
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareFailures(a: RuleFailure, b: RuleFailure): number {
  return (
    compareStrings(a.filePath, b.filePath) ||
    a.line - b.line ||
    a.column - b.column ||
    compareStrings(a.severity, b.severity) ||
    compareStrings(a.message, b.message)
  );
}

function deduplicateAndSortFailures(
  failures: ReadonlyArray<RuleFailure>
): RuleFailure[] {
  if (failures.length <= 1) return [...failures];
  const sorted = [...failures].sort(compareFailures);
  const unique: RuleFailure[] = [];
  const seen = new Set<string>();

  for (const failure of sorted) {
    const key = [
      failure.filePath,
      failure.line,
      failure.column,
      failure.severity,
      failure.message,
    ].join('\0');
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(failure);
    }
  }
  return unique;
}

function normalizeAndSortResults(
  results: ReadonlyArray<RuleResult>
): RuleResult[] {
  const normalized = results.map((result) => ({
    ...result,
    failures: deduplicateAndSortFailures(result.failures),
  }));

  return normalized.sort((a, b) => {
    const fileA = a.failures[0]?.filePath ?? '';
    const fileB = b.failures[0]?.filePath ?? '';
    return (
      compareStrings(a.ruleName, b.ruleName) ||
      compareStrings(fileA, fileB) ||
      compareStrings(a.taskId ?? '', b.taskId ?? '')
    );
  });
}

function partitionCachedTasks(
  skippedTasks: ReadonlyArray<Task>,
  cachedResults: ReadonlyMap<string, unknown> | undefined
): { readonly resolved: RuleResult[]; readonly missing: Task[] } {
  if (!cachedResults) {
    return { resolved: [], missing: [...skippedTasks] };
  }

  const resolved: RuleResult[] = [];
  const missing: Task[] = [];
  for (const task of skippedTasks) {
    const result = cachedResults.get(task.taskId);
    if (result && isRuleResult(result)) {
      resolved.push(result);
    } else {
      missing.push(task);
    }
  }
  return { resolved, missing };
}

async function fetchMissingCachedResults(
  tasksToFetch: ReadonlyArray<Task>,
  cache: CacheContext
): Promise<RuleResult[]> {
  debug(
    'engine',
    `Fetching ${tasksToFetch.length} results from cache service...`
  );
  const taskIds = tasksToFetch.map((t) => t.taskId);
  const cachedEntries = await cache.results.getMany(taskIds);
  const fetched: RuleResult[] = [];

  for (const task of tasksToFetch) {
    const entry = cachedEntries.get(task.taskId);
    if (entry && isRuleResult(entry)) {
      fetched.push(entry);
    }
  }
  return fetched;
}

export async function retrieveSkippedResults(
  skippedTasks: ReadonlyArray<Task>,
  cachedResults: ReadonlyMap<string, unknown> | undefined,
  cache?: CacheContext
): Promise<RuleResult[]> {
  if (skippedTasks.length === 0) return [];

  debug(
    'engine',
    `Retrieving results for ${skippedTasks.length} skipped tasks...`
  );

  const { resolved, missing } = partitionCachedTasks(
    skippedTasks,
    cachedResults
  );
  if (missing.length > 0 && cache) {
    const fetched = await fetchMissingCachedResults(missing, cache);
    resolved.push(...fetched);
  }

  debug('engine', `Retrieved ${resolved.length} results from cache`);
  return resolved;
}

function validatePrecomputedAnalysis(
  value: unknown
): AnalysisResult | undefined {
  if (!value) return undefined;
  if (!isValidAnalysisResult(value)) {
    debug(
      'engine',
      'Precomputed analysis failed schema validation — discarding stale cache entry and re-running analysis'
    );
    return undefined;
  }
  debug(
    'engine',
    'Returning precomputed analysis from cache (global hash match)'
  );
  return value;
}

function aggregateDiagnostics(
  input: DiagnosticAggregationInput
): AggregatedAnalysisOutput {
  const combined = normalizeAndSortResults([
    ...input.executedResults,
    ...input.skippedResults,
  ]);
  const cacheHitRate =
    input.totalTasks > 0
      ? input.skippedResults.length / input.totalTasks
      : undefined;

  const analysisResult: AnalysisResult = {
    results: combined,
    parseErrors: [...(input.parseErrors ?? [])],
    stats: calculateStats(combined, input.startTime, cacheHitRate),
  };

  return {
    analysisResult,
    stageTimings: [...(input.stageTimings ?? [])],
  };
}

/**
 * Creates a deterministic DiagnosticAggregator owning result validation,
 * cached-result retrieval, deduplication, deterministic sorting, stats, and stage timings.
 */
export function createDiagnosticAggregator(): DiagnosticAggregator {
  return {
    validatePrecomputed: validatePrecomputedAnalysis,
    retrieveSkippedResults,
    aggregate: aggregateDiagnostics,
  };
}
