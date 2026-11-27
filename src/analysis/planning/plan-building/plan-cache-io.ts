/**
 * @fileoverview Plan cache warmup, load, persistence, and incremental task filtering (ARC-23).
 */
import {
  type AnalysisResult,
  createInfrastructureError,
  debug,
  type InfrastructureErrorCollector,
} from '../../../core/index.js';
import { filterCachedTasks } from '../incremental-analysis/incremental.js';
import {
  calculateGlobalHash,
  warmupHashCache,
} from '../task-identity/hashing.js';
import {
  deserializePlan,
  PLAN_SCHEMA_VERSION,
  serializePlan,
} from '../task-identity/serialize.js';
import type {
  ExecutionPlanOptions,
  ExecutionPlanOutput,
  Task,
  TaskBuilderContext,
} from '../models/index.js';
import { buildPrecomputedOutput } from './plan-converter.js';

export const warmHashCacheIfPossible = async (
  options: ExecutionPlanOptions,
  context: TaskBuilderContext
): Promise<void> => {
  if (!options.cache) return;
  debug('planner', 'Warming up hash cache from metadata index...');
  const start = performance.now();
  await warmupHashCache(
    options.files,
    options.cache.metas,
    context.hashCache!,
    context.fs
  );
  debug(
    'planner',
    `Metadata warmup took ${(performance.now() - start).toFixed(2)}ms`
  );
};

export const tryLoadPlanFromCache = async (
  options: ExecutionPlanOptions,
  context: TaskBuilderContext,
  errorCollector?: InfrastructureErrorCollector
): Promise<ExecutionPlanOutput | null> => {
  if (!options.cache) return null;

  const { files, rules } = options;
  const globalHash = await calculateGlobalHash(
    files,
    rules,
    context.hashCache!,
    options.cacheKeyCtx,
    context.fs
  );
  context.globalHash = globalHash;

  if (options.incremental?.forceRerun) return null;

  const precomputedAnalysis =
    await options.cache.analysis.get<AnalysisResult>(globalHash);
  if (precomputedAnalysis) {
    if (options.debug) {
      debug('planner', 'Analysis results cached (Short-circuit enabled)');
    }
    return buildPrecomputedOutput(globalHash, precomputedAnalysis);
  }

  const tIOStart = performance.now();
  const cachedData = await options.cache.plans.get(globalHash);
  const tIOEnd = performance.now();
  if (!cachedData) return null;

  const tDeserStart = performance.now();
  let output: ExecutionPlanOutput;
  try {
    const versioned = cachedData as { v?: number };
    output =
      versioned.v === PLAN_SCHEMA_VERSION
        ? deserializePlan(cachedData as Parameters<typeof deserializePlan>[0])
        : (cachedData as ExecutionPlanOutput);
  } catch (deserErr) {
    debug(
      'planner',
      'Plan cache deserialization failed — deleting corrupted entry and rebuilding'
    );
    try {
      await options.cache.plans.delete?.(globalHash);
    } catch (deleteErr) {
      debug(
        'planner',
        `Could not delete corrupted plan entry: ${deleteErr instanceof Error ? deleteErr.message : String(deleteErr)}`
      );
    }
    if (errorCollector) {
      errorCollector.record(
        createInfrastructureError('CacheCorruption', {
          cause:
            deserErr instanceof Error ? deserErr.message : String(deserErr),
          phase: 'planner',
          recoverable: true,
          details: { globalHash },
        })
      );
    }
    return null;
  }
  const tDeserEnd = performance.now();

  if (options.debug) {
    debug('planner', 'Plan cache HIT');
    debug('planner', `  IO:    ${(tIOEnd - tIOStart).toFixed(2)}ms`);
    debug('planner', `  Deser: ${(tDeserEnd - tDeserStart).toFixed(2)}ms`);
  }

  return { ...output, globalHash };
};

export const savePlanToCacheIfEnabled = async (
  options: ExecutionPlanOptions,
  context: TaskBuilderContext,
  output: ExecutionPlanOutput
): Promise<void> => {
  if (!options.cache || !context.globalHash) return;

  const start = performance.now();
  debug('planner', 'Saving execution plan to cache...');
  const compact = serializePlan(output);
  await options.cache.plans.set(context.globalHash, compact);
  debug(
    'planner',
    `  Plan cache saved in ${(performance.now() - start).toFixed(2)}ms`
  );
};

export interface SplitTasksResult {
  readonly tasks: ReadonlyArray<Task>;
  readonly skippedTasks: ReadonlyArray<Task>;
  readonly cachedResults?: ReadonlyMap<string, unknown>;
  readonly changedFiles?: ReadonlyArray<string>;
  readonly cachedFiles?: ReadonlyArray<string>;
}

export const splitTasksAgainstCache = async (
  options: ExecutionPlanOptions,
  allTasks: ReadonlyArray<Task>
): Promise<SplitTasksResult> => {
  if (!options.cache) {
    return { tasks: allTasks, skippedTasks: [] };
  }

  debug('planner', 'Filtering cached tasks...');
  const incremental = await filterCachedTasks(
    allTasks,
    options.cache.results,
    options.incremental
  );

  const changedFiles = [...new Set(incremental.tasks.map((t) => t.filePath))];
  const cachedFiles = [
    ...new Set(incremental.skippedTasks.map((t) => t.filePath)),
  ].filter((f) => !changedFiles.includes(f));

  return {
    tasks: incremental.tasks,
    skippedTasks: incremental.skippedTasks,
    cachedResults: incremental.cachedResults,
    changedFiles,
    cachedFiles,
  };
};
