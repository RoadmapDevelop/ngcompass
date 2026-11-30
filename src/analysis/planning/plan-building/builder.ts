import { initDefaultHasher as initHasher } from '../task-identity/default-hasher.js';
import {
  createMemoryFileSystemPort,
  debug,
  Err,
  InfrastructureErrorCollector,
  Ok,
  time,
  timeLog,
  type ResolvedRule,
  type Result,
} from '../../../core/index.js';
/**
 * @fileoverview Thin execution plan builder coordinating cache lookup,
 * component-graph discovery, task building, and index generation (ARC-23).
 */
import { buildIndexes } from '../incremental-analysis/indexes.js';
import type {
  ExecutionPlanOptions,
  ExecutionPlanOutput,
  FileType,
  Task,
  TaskBuilderContext,
} from '../models/index.js';
import { ComponentDependencyGraph } from '../resource-discovery/component-graph.js';
import {
  savePlanToCacheIfEnabled,
  splitTasksAgainstCache,
  tryLoadPlanFromCache,
  warmHashCacheIfPossible,
} from './plan-cache-io.js';
import { convertTasksToPlan } from './plan-converter.js';
import { buildAllTasks } from './task-discovery.js';

export const buildExecutionPlan = async (
  options: ExecutionPlanOptions
): Promise<Result<ExecutionPlanOutput>> => {
  const timerLabel = 'buildExecutionPlan';
  time(timerLabel);

  try {
    return await executeBuildPlan(options, timerLabel);
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    debug('planner', `Error building plan: ${err.message}`);
    return Err(
      new Error(`Failed to build execution plan: ${err.message}`, {
        cause: err,
      })
    );
  }
};

const executeBuildPlan = async (
  options: ExecutionPlanOptions,
  timerLabel: string
): Promise<Result<ExecutionPlanOutput>> => {
  await initHasher();

  const { files, rules } = options;
  debug(
    'planner',
    `Building execution plan for ${files.length} files and ${rules.size} rules`
  );

  const validationError = validateBuildInputs(files, rules);
  if (validationError) return Err(validationError);

  const context = createTaskBuilderContext(options);
  const fileTypeCache = new Map<string, FileType>();
  const errorCollector = new InfrastructureErrorCollector();

  await warmHashCacheIfPossible(options, context);
  const cachedPlan = await tryLoadPlanFromCache(options, context, errorCollector);
  if (cachedPlan?.precomputedAnalysis) {
    timeLog(timerLabel, 'planner', 'Full analysis cached — returning precomputed result');
    return Ok(cachedPlan);
  }
  if (!cachedPlan) await prepareComponentGraph(options, context);

  const allTasks = cachedPlan
    ? (timeLog(timerLabel, 'planner', 'Execution plan loaded from cache'), cachedPlan.tasks)
    : await buildAndPersistTasks(options, context, fileTypeCache);

  return Ok(await finalizeExecutionPlan(options, context, { allTasks, fileTypeCache, timerLabel }));
};

const finalizeExecutionPlan = async (
  options: ExecutionPlanOptions,
  context: TaskBuilderContext,
  state: {
    readonly allTasks: ReadonlyArray<Task>;
    readonly fileTypeCache: Map<string, FileType>;
    readonly timerLabel: string;
  }
): Promise<ExecutionPlanOutput> => {
  const { tasks, skippedTasks, cachedResults, changedFiles, cachedFiles } =
    await splitTasksAgainstCache(options, state.allTasks);

  debug('planner', 'Converting tasks to file-centric plan...');
  const plan = convertTasksToPlan(tasks, options.rules, state.fileTypeCache);

  debug('planner', `Building indexes for ${tasks.length} tasks...`);
  const indexes = buildIndexes(plan, tasks);

  timeLog(state.timerLabel, 'planner', 'Execution plan built');
  return {
    tasks,
    plan,
    indexes,
    skippedTasks,
    cachedResults,
    globalHash: context.globalHash,
    changedFiles,
    cachedFiles,
  };
};

export const getExecutionPlanSummary = (
  output: ExecutionPlanOutput
): string => {
  const { stats } = output.indexes;
  return [
    '--- Execution Plan Summary ---',
    `Total files: ${stats.totalFiles}`,
    `Total tasks: ${stats.totalTasks}`,
    `Avg tasks per file: ${stats.avgTasksPerFile.toFixed(1)}`,
    `Files with templates: ${stats.filesWithTemplates}`,
    `Files with styles: ${stats.filesWithStyles}`,
    `Files with specs: ${stats.filesWithSpecs}`,
    '',
  ].join('\n');
};

const validateBuildInputs = (
  files: ReadonlyArray<string>,
  rules: ReadonlyMap<string, ResolvedRule>
): Error | null => {
  if (files.length === 0) return new Error('No files to analyze');
  if (rules.size === 0) return new Error('No rules configured');
  return null;
};

const createTaskBuilderContext = (
  options?: Pick<ExecutionPlanOptions, 'cacheKeyCtx' | 'fs'>
): TaskBuilderContext => ({
  hashCache: new Map(),
  resourceCache: new Map(),
  directoryCache: new Map(),
  cacheKeyCtx: options?.cacheKeyCtx,
  fs: options?.fs ?? createMemoryFileSystemPort(),
});

const prepareComponentGraph = async (
  options: ExecutionPlanOptions,
  context: TaskBuilderContext
): Promise<void> => {
  const graph = new ComponentDependencyGraph();
  await graph.build(options.files, context.fs);
  context.componentGraph = graph;
  context.graphStats = { hits: 0, misses: 0, fallbacks: 0 };
  debug('planner', 'Component dependency graph built');
};

const buildAndPersistTasks = async (
  options: ExecutionPlanOptions,
  context: TaskBuilderContext,
  fileTypeCache: Map<string, FileType>
): Promise<ReadonlyArray<Task>> => {
  debug('planner', 'Building tasks...');
  const allTasks = await buildAllTasks({
    files: options.files,
    rules: options.rules,
    context,
    fileTypeCache,
    parallelThreshold: options.parallelThreshold,
    workerCount: options.workerCount,
    overrides: options.overrides,
  });

  if (options.debug && context.graphStats) {
    const { hits, misses, fallbacks } = context.graphStats;
    debug(
      'planner',
      `Graph stats — hits: ${hits}, misses: ${misses}, fallbacks: ${fallbacks}`
    );
  }

  if (options.cache && context.globalHash) {
    debug('planner', 'Converting all tasks to full plan for cache...');
    const fullPlan = convertTasksToPlan(allTasks, options.rules, fileTypeCache);
    const fullIndexes = buildIndexes(fullPlan, allTasks);
    await savePlanToCacheIfEnabled(options, context, {
      tasks: allTasks,
      plan: fullPlan,
      indexes: fullIndexes,
      skippedTasks: [],
      globalHash: context.globalHash,
    });
  }

  return allTasks;
};
