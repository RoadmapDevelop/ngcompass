import type { CacheContext } from '../../core/index.js';
import {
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

export function isRuleResult(value: unknown): value is RuleResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v['ruleName'] !== 'string') return false;
  if (!Array.isArray(v['failures'])) return false;
  for (const f of v['failures'] as unknown[]) {
    if (!f || typeof f !== 'object') return false;
    const failure = f as Record<string, unknown>;
    if (typeof failure['filePath'] !== 'string') return false;
    if (typeof failure['line'] !== 'number') return false;
    if (typeof failure['column'] !== 'number') return false;
    if (typeof failure['severity'] !== 'string') return false;
  }
  return true;
}

export function isValidAnalysisResult(value: unknown): value is AnalysisResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v['results'])) return false;
  if (!Array.isArray(v['parseErrors'])) return false;
  if (!v['stats'] || typeof v['stats'] !== 'object') return false;
  const stats = v['stats'] as Record<string, unknown>;
  if (typeof stats['totalFiles'] !== 'number') return false;
  if (typeof stats['totalErrors'] !== 'number') return false;
  if (typeof stats['totalWarnings'] !== 'number') return false;
  if (typeof stats['duration'] !== 'number') return false;
  return true;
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

  const skippedResults: RuleResult[] = [];
  const tasksToFetch: Task[] = [];

  if (cachedResults) {
    for (const task of skippedTasks) {
      const result = cachedResults.get(task.taskId);
      if (result && isRuleResult(result)) {
        skippedResults.push(result);
      } else {
        tasksToFetch.push(task);
      }
    }
  } else {
    tasksToFetch.push(...skippedTasks);
  }

  if (tasksToFetch.length > 0 && cache) {
    debug(
      'engine',
      `Fetching ${tasksToFetch.length} results from cache service...`
    );
    const taskIds = tasksToFetch.map((t) => t.taskId);
    const cachedEntries = await cache.results.getMany(taskIds);

    for (const task of tasksToFetch) {
      const entry = cachedEntries.get(task.taskId);
      if (entry && isRuleResult(entry)) {
        skippedResults.push(entry);
      }
    }
  }

  debug('engine', `Retrieved ${skippedResults.length} results from cache`);
  return skippedResults;
}

/**
 * Creates a deterministic DiagnosticAggregator owning result validation,
 * cached-result retrieval, deduplication, deterministic sorting, stats, and stage timings.
 */
export function createDiagnosticAggregator(): DiagnosticAggregator {
  return {
    validatePrecomputed(value: unknown): AnalysisResult | undefined {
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
    },

    retrieveSkippedResults,

    aggregate(input: DiagnosticAggregationInput): AggregatedAnalysisOutput {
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
    },
  };
}
