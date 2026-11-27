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
import { createAnalysisSession } from '../analysis/analysis-session.js';
import type { AnalysisOptions } from '../models/index.js';
import {
  createFailureIsolationPolicy,
  createProgressPublisher,
} from '../policies/index.js';
import {
  createDefaultStrategyRegistry,
  partitionTasksIntoSlices,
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

function resolveWorkerBudget(requestedMaxWorkers: number | undefined): number {
  const cpuCount = os.cpus().length;
  const defaultWorkers = Math.max(1, Math.min(4, cpuCount - 1));
  return Math.max(1, Math.min(requestedMaxWorkers ?? defaultWorkers, cpuCount));
}

/**
 * Thin workflow coordinator: validates precomputed results, partitions tasks
 * into capability slices, dispatches slices via ExecutionStrategyRegistry,
 * aggregates diagnostics deterministically, and persists the global cache.
 */
export function createAnalysisCoordinator(
  coordinatorOptions: AnalysisCoordinatorOptions = {}
): AnalysisCoordinator {
  const strategies =
    coordinatorOptions.strategies ?? createDefaultStrategyRegistry();
  const aggregator =
    coordinatorOptions.aggregator ?? createDiagnosticAggregator();

  return {
    async run(
      plan: ExecutionPlanOutput,
      options: AnalysisOptions
    ): Promise<Result<AnalysisResult>> {
      const ownsSession = !options.session;
      const session =
        options.session ?? createAnalysisSession({ signal: options.signal });

      try {
        session.throwIfAborted();
        const precomputed = aggregator.validatePrecomputed(plan.precomputedAnalysis);
        if (precomputed) return Ok(precomputed);

        const startTime = performance.now();
        const totalTasks = plan.tasks.length + plan.skippedTasks.length;
        const progress = createProgressPublisher({
          totalTasks,
          initialCompleted: plan.skippedTasks.length,
          onProgress: options.onProgress,
          onFileProgress: options.onFileProgress,
          onNotice: options.onNotice,
          onFileSkipped: options.onFileSkipped,
        });

        const slices = partitionTasksIntoSlices(plan.tasks, options);
        const strategyContext: ExecutionStrategyContext = {
          options,
          session,
          effectiveMaxWorkers: resolveWorkerBudget(options.maxWorkers),
          parallelThreshold: options.parallelThreshold ?? DEFAULT_PARALLEL_THRESHOLD,
          startTime,
          notifyProgress: (delta) => progress.advance(delta),
          onFileProgress: (event) => progress.emitFileProgress(event),
        };

        const executedResults: RuleResult[] = [];
        const parseErrors: ParseError[] = [];
        const stageTimings: StageTiming[] = [];

        for (const slice of slices) {
          progress.startStage(slice.capabilityClass);
          const strategy = strategies.selectOrThrow(slice, strategyContext);
          const outcome = await strategy.execute(slice, strategyContext);
          executedResults.push(...outcome.results);
          parseErrors.push(...outcome.parseErrors);
          stageTimings.push({ stage: outcome.strategyId, durationMs: outcome.durationMs });
          progress.completeStage(slice.capabilityClass, outcome.durationMs);
        }

        const skippedResults = await aggregator.retrieveSkippedResults(
          plan.skippedTasks,
          plan.cachedResults,
          options.cache
        );
        const { analysisResult } = aggregator.aggregate({
          executedResults,
          skippedResults,
          parseErrors,
          totalTasks,
          startTime,
          stageTimings,
        });

        const isolation = createFailureIsolationPolicy({ errorCollector: options.errorCollector });
        await persistGlobalAnalysisCache(plan.globalHash, analysisResult, options, isolation);

        return Ok(analysisResult);
      } catch (error) {
        return Err(error instanceof Error ? error : new Error(String(error)));
      } finally {
        if (ownsSession) session.dispose();
      }
    },
  };
}

export async function runAnalysis(
  plan: ExecutionPlanOutput,
  options: AnalysisOptions
): Promise<Result<AnalysisResult>> {
  return createAnalysisCoordinator().run(plan, options);
}
