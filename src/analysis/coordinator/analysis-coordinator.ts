import os from 'node:os';

import {
  type AnalysisResult,
  Err,
  Ok,
  type ParseError,
  type Result,
  type RuleResult,
} from '../../core/index.js';
import type { ExecutionPlanOutput } from '../planning/index.js';

import {
  createDiagnosticAggregator,
  persistGlobalAnalysisCache,
  type DiagnosticAggregator,
  type StageTiming,
} from '../aggregation/index.js';
import {
  createAnalysisSession,
  type AnalysisSession,
} from '../analysis/analysis-session.js';
import type { AnalysisOptions } from '../models/index.js';
import {
  createFailureIsolationPolicy,
  createProgressPublisher,
  type ProgressPublisher,
} from '../policies/index.js';
import {
  createDefaultStrategyRegistry,
  partitionTasksIntoSlices,
  type ExecutionPlanSlice,
  type ExecutionStrategyContext,
  type ExecutionStrategyRegistry,
} from '../strategies/index.js';

const DEFAULT_PARALLEL_THRESHOLD = 150;

export interface AnalysisCoordinatorOptions {
  readonly strategies?: ExecutionStrategyRegistry;
  readonly aggregator?: DiagnosticAggregator;
}

export interface AnalysisCoordinator {
  run(
    plan: ExecutionPlanOutput,
    options: AnalysisOptions
  ): Promise<Result<AnalysisResult>>;
}

interface ResolvedCoordinatorDeps {
  readonly strategies: ExecutionStrategyRegistry;
  readonly aggregator: DiagnosticAggregator;
}

interface StrategyContextInput {
  readonly options: AnalysisOptions;
  readonly session: AnalysisSession;
  readonly startTime: number;
  readonly progress: ProgressPublisher;
}

interface SliceExecutionInput {
  readonly slices: ReadonlyArray<ExecutionPlanSlice>;
  readonly strategies: ExecutionStrategyRegistry;
  readonly context: ExecutionStrategyContext;
  readonly progress: ProgressPublisher;
}

interface SliceExecutionAggregate {
  readonly executedResults: RuleResult[];
  readonly parseErrors: ParseError[];
  readonly stageTimings: StageTiming[];
}

interface CoordinatorPlanInput {
  readonly plan: ExecutionPlanOutput;
  readonly options: AnalysisOptions;
  readonly session: AnalysisSession;
  readonly deps: ResolvedCoordinatorDeps;
}

function resolveWorkerBudget(requestedMaxWorkers: number | undefined): number {
  const cpuCount = os.cpus().length;
  const defaultWorkers = Math.max(1, Math.min(4, cpuCount - 1));
  return Math.max(1, Math.min(requestedMaxWorkers ?? defaultWorkers, cpuCount));
}

function buildProgressPublisher(
  plan: ExecutionPlanOutput,
  options: AnalysisOptions,
  totalTasks: number
): ProgressPublisher {
  return createProgressPublisher({
    totalTasks,
    initialCompleted: plan.skippedTasks.length,
    onProgress: options.onProgress,
    onFileProgress: options.onFileProgress,
    onNotice: options.onNotice,
    onFileSkipped: options.onFileSkipped,
  });
}

function buildStrategyContext(
  input: StrategyContextInput
): ExecutionStrategyContext {
  const { options, session, startTime, progress } = input;
  return {
    options,
    session,
    effectiveMaxWorkers: resolveWorkerBudget(options.maxWorkers),
    parallelThreshold: options.parallelThreshold ?? DEFAULT_PARALLEL_THRESHOLD,
    startTime,
    notifyProgress: (delta) => progress.advance(delta),
    onFileProgress: (event) => progress.emitFileProgress(event),
  };
}

async function executeSlices(
  input: SliceExecutionInput
): Promise<SliceExecutionAggregate> {
  const executedResults: RuleResult[] = [];
  const parseErrors: ParseError[] = [];
  const stageTimings: StageTiming[] = [];

  for (const slice of input.slices) {
    input.progress.startStage(slice.capabilityClass);
    const strategy = input.strategies.selectOrThrow(slice, input.context);
    const outcome = await strategy.execute(slice, input.context);
    executedResults.push(...outcome.results);
    parseErrors.push(...outcome.parseErrors);
    stageTimings.push({
      stage: outcome.strategyId,
      durationMs: outcome.durationMs,
    });
    input.progress.completeStage(slice.capabilityClass, outcome.durationMs);
  }

  return { executedResults, parseErrors, stageTimings };
}

interface FinalizeAnalysisInput {
  readonly plan: ExecutionPlanOutput;
  readonly options: AnalysisOptions;
  readonly aggregator: DiagnosticAggregator;
  readonly execution: SliceExecutionAggregate;
  readonly totalTasks: number;
  readonly startTime: number;
}

async function finalizeAndCacheAnalysis(
  input: FinalizeAnalysisInput
): Promise<AnalysisResult> {
  const { plan, options, aggregator, execution, totalTasks, startTime } = input;
  const skippedResults = await aggregator.retrieveSkippedResults(
    plan.skippedTasks,
    plan.cachedResults,
    options.cache
  );
  const { analysisResult } = aggregator.aggregate({
    executedResults: execution.executedResults,
    skippedResults,
    parseErrors: execution.parseErrors,
    totalTasks,
    startTime,
    stageTimings: execution.stageTimings,
  });

  const isolation = createFailureIsolationPolicy({
    errorCollector: options.errorCollector,
  });
  await persistGlobalAnalysisCache({
    globalHash: plan.globalHash,
    result: analysisResult,
    options,
    isolation,
  });
  return analysisResult;
}

async function executeCoordinatorPlan(
  input: CoordinatorPlanInput
): Promise<AnalysisResult> {
  const { plan, options, session, deps } = input;
  session.throwIfAborted();
  const precomputed = deps.aggregator.validatePrecomputed(
    plan.precomputedAnalysis
  );
  if (precomputed) return precomputed;

  const startTime = performance.now();
  const totalTasks = plan.tasks.length + plan.skippedTasks.length;
  const progress = buildProgressPublisher(plan, options, totalTasks);
  const slices = partitionTasksIntoSlices(plan.tasks, options);
  const context = buildStrategyContext({ options, session, startTime, progress });
  const execution = await executeSlices({
    slices,
    strategies: deps.strategies,
    context,
    progress,
  });

  return finalizeAndCacheAnalysis({
    plan,
    options,
    aggregator: deps.aggregator,
    execution,
    totalTasks,
    startTime,
  });
}

async function runCoordinatorPlan(
  plan: ExecutionPlanOutput,
  options: AnalysisOptions,
  deps: ResolvedCoordinatorDeps
): Promise<Result<AnalysisResult>> {
  const ownsSession = !options.session;
  const session =
    options.session ?? createAnalysisSession({ signal: options.signal });

  try {
    const analysisResult = await executeCoordinatorPlan({
      plan,
      options,
      session,
      deps,
    });
    return Ok(analysisResult);
  } catch (error) {
    return Err(error instanceof Error ? error : new Error(String(error)));
  } finally {
    if (ownsSession) session.dispose();
  }
}

/**
 * Thin workflow coordinator: validates precomputed results, partitions tasks
 * into capability slices, dispatches slices via ExecutionStrategyRegistry,
 * aggregates diagnostics deterministically, and persists the global cache.
 */
export function createAnalysisCoordinator(
  coordinatorOptions: AnalysisCoordinatorOptions = {}
): AnalysisCoordinator {
  const deps: ResolvedCoordinatorDeps = {
    strategies:
      coordinatorOptions.strategies ?? createDefaultStrategyRegistry(),
    aggregator: coordinatorOptions.aggregator ?? createDiagnosticAggregator(),
  };

  return {
    run(plan, options) {
      return runCoordinatorPlan(plan, options, deps);
    },
  };
}

export async function runAnalysis(
  plan: ExecutionPlanOutput,
  options: AnalysisOptions
): Promise<Result<AnalysisResult>> {
  return createAnalysisCoordinator().run(plan, options);
}
