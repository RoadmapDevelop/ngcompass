import os from 'node:os';

import { CacheContext } from '@ngcompass/cache';
import {
  AnalysisResult,
  createInfrastructureError,
  debug,
  Err,
  Ok,
  Result,
  RuleResult,
} from '@ngcompass/common';
import { ExecutionPlanOutput, Task } from '@ngcompass/planner';

import { createAnalysisSession } from '../analysis/analysis-session.js';
import { calculateStats } from '../analysis/analysis-stats.js';
import type { AnalysisOptions } from '../models/index.js';
import {
  createExecutionStrategyRegistry,
  createInProcessSyntaxStrategy,
  createTypeAwareProcessStrategy,
  createWorkerSyntaxStrategy,
} from '../strategies/index.js';

const MAX_FULL_ANALYSIS_CACHE_RESULTS = 20_000;
const DEFAULT_PARALLEL_THRESHOLD = 150;

export type { AnalysisContext } from '../models/index.js';
export { createAnalysisContext } from '../analysis/analysis-context.js';
export {
  computeAdaptiveFileBudget,
  resolveChildExecArgv,
} from '../strategies/index.js';

function isRuleResult(value: unknown): value is RuleResult {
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

function isValidAnalysisResult(value: unknown): value is AnalysisResult {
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

export async function runAnalysis(
  plan: ExecutionPlanOutput,
  options: AnalysisOptions
): Promise<Result<AnalysisResult>> {
  const ownsSession = !options.session;
  const session =
    options.session ?? createAnalysisSession({ signal: options.signal });
  try {
    session.throwIfAborted();
    if (plan.precomputedAnalysis) {
      if (!isValidAnalysisResult(plan.precomputedAnalysis)) {
        debug(
          'engine',
          'Precomputed analysis failed schema validation — discarding stale cache entry and re-running analysis'
        );
      } else {
        debug(
          'engine',
          'Returning precomputed analysis from cache (global hash match)'
        );
        return Ok(plan.precomputedAnalysis);
      }
    }

    const startTime = performance.now();
    const { tasks, skippedTasks, cachedResults } = plan;

    const cpuCount = os.cpus().length;
    const defaultWorkerCount = Math.max(1, Math.min(4, cpuCount - 1));
    const effectiveMaxWorkers = Math.max(
      1,
      Math.min(options.maxWorkers ?? defaultWorkerCount, cpuCount)
    );
    const parallelThreshold =
      options.parallelThreshold ?? DEFAULT_PARALLEL_THRESHOLD;

    const typeAwareTasks = tasks.filter(
      (t) => !!t.needsTypeChecker || !!t.needsProjectContext
    );
    const workerTasks = tasks.filter(
      (t) => !t.needsTypeChecker && !t.needsProjectContext
    );
    debug(
      'engine',
      `workerTasks: ${workerTasks.length}, typeAwareTasks: ${typeAwareTasks.length}`
    );

    const grandTotal = tasks.length + skippedTasks.length;
    let globalDone = skippedTasks.length;
    const notifyProgress = (delta: number) => {
      globalDone = Math.min(globalDone + delta, grandTotal);
      options.onProgress?.(globalDone, grandTotal);
    };
    if (skippedTasks.length > 0) options.onProgress?.(globalDone, grandTotal);

    const strategyRegistry = createExecutionStrategyRegistry([
      createWorkerSyntaxStrategy(),
      createInProcessSyntaxStrategy(),
      createTypeAwareProcessStrategy(),
    ]);
    const strategyContext = {
      options,
      session,
      effectiveMaxWorkers,
      parallelThreshold,
      startTime,
      notifyProgress,
      onFileProgress: options.onFileProgress,
    };

    const executedResults: RuleResult[] = [];

    if (workerTasks.length > 0) {
      const syntaxSlice = {
        capabilityClass: 'syntax' as const,
        tasks: workerTasks,
        rootDir: options.rootDir,
      };
      const strategy = strategyRegistry.selectOrThrow(
        syntaxSlice,
        strategyContext
      );
      const syntaxResult = await strategy.execute(syntaxSlice, strategyContext);
      executedResults.push(...syntaxResult.results);
    }

    if (typeAwareTasks.length > 0 && !options.skipTypeCheck) {
      const typeAwareSlice = {
        capabilityClass: 'type-aware' as const,
        tasks: typeAwareTasks,
        rootDir: options.rootDir,
      };
      const strategy = strategyRegistry.selectOrThrow(
        typeAwareSlice,
        strategyContext
      );
      const typeAwareResult = await strategy.execute(
        typeAwareSlice,
        strategyContext
      );
      executedResults.push(...typeAwareResult.results);
    } else if (typeAwareTasks.length > 0 && options.skipTypeCheck) {
      debug(
        'engine',
        `Skipping ${typeAwareTasks.length} type-aware tasks (--skip-type-check)`
      );
    }

    const skippedResults = await retrieveSkippedResults(
      skippedTasks,
      cachedResults,
      options.cache
    );

    const successful = [...executedResults, ...skippedResults];
    const totalTasks = tasks.length + skippedTasks.length;
    const cacheHitRate =
      totalTasks > 0 ? skippedResults.length / totalTasks : undefined;

    const finalResult: AnalysisResult = {
      results: successful,
      parseErrors: [],
      stats: calculateStats(successful, startTime, cacheHitRate),
    };

    if (
      options.cache &&
      plan.globalHash &&
      finalResult.results.length <= MAX_FULL_ANALYSIS_CACHE_RESULTS
    ) {
      debug('engine', 'Caching full analysis result for global hash...');
      if (options.debug) {
        debug(
          'engine',
          `Analysis Results: ${finalResult.results.length} items`
        );
        if (finalResult.results.length > 0) {
          debug(
            'engine',
            `Sample item keys: ${Object.keys(finalResult.results[0]).join(', ')}`
          );
        }
      }
      try {
        await options.cache.analysis.set(plan.globalHash, finalResult);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        debug('engine', `Failed to cache analysis result: ${msg}`);
        options.errorCollector?.record(
          createInfrastructureError('IOError', {
            cause: `Failed to write analysis cache: ${msg}`,
            phase: 'engine',
            recoverable: true,
          })
        );
      }
    } else if (options.cache && plan.globalHash) {
      debug(
        'engine',
        `Skipping full analysis cache: ${finalResult.results.length} results exceeds ${MAX_FULL_ANALYSIS_CACHE_RESULTS} result safety limit`
      );
    }

    return Ok(finalResult);
  } catch (e) {
    return Err(e instanceof Error ? e : new Error(String(e)));
  } finally {
    if (ownsSession) session.dispose();
  }
}

const retrieveSkippedResults = async (
  skippedTasks: ReadonlyArray<Task>,
  cachedResults: ReadonlyMap<string, unknown> | undefined,
  cache?: CacheContext
): Promise<RuleResult[]> => {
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
};
