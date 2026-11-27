import {
  createInfrastructureError,
  debug,
  type InfrastructureErrorCollector,
  type RuleResult,
} from '@ngcompass/common';
import { groupTasksByFile, type Task } from '@ngcompass/planner';
import pLimit from 'p-limit';

import { createAnalysisContext } from '../analysis/analysis-context.js';
import { buildFileProgress } from '../analysis/progress.js';
import { executeBatchedTasks } from '../execution/runner.js';
import type {
  AnalysisContext,
  AnalysisFileProgress,
  RuleExecutor,
} from '../models/index.js';
import type {
  ExecutionPlanSlice,
  ExecutionStrategy,
  ExecutionStrategyContext,
  ExecutionStrategyResult,
} from './contracts.js';

export interface LocalBatchExecutionOptions {
  readonly tasks: ReadonlyArray<Task>;
  readonly context: AnalysisContext;
  readonly concurrency: number;
  readonly typeAware?: boolean;
  readonly errorCollector?: InfrastructureErrorCollector;
  readonly ruleExecutor?: RuleExecutor;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: number) => void;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
}

/**
 * Executes file-grouped task batches in-process against a supplied AnalysisContext,
 * preserving single-pass AST sharing per file and deterministic eviction/cleanup.
 */
export async function executeLocalFileBatches(
  options: LocalBatchExecutionOptions
): Promise<RuleResult[]> {
  const {
    tasks,
    context,
    concurrency,
    typeAware = false,
    errorCollector,
    ruleExecutor,
    signal,
    onDelta,
    onFileProgress,
  } = options;

  const tasksByFile = groupTasksByFile(tasks);
  debug(
    'engine',
    `Grouped ${tasks.length} tasks into ${tasksByFile.size} file batches`
  );

  const limit = pLimit(Math.max(1, concurrency));
  const results = await Promise.all(
    Array.from(tasksByFile.values()).map((fileTasks) =>
      limit(async () => {
        if (signal?.aborted) {
          throw signal.reason ?? new Error('Analysis aborted');
        }
        const filePath = fileTasks[0]?.filePath;
        const fileStart = performance.now();
        try {
          const batchResults = await executeBatchedTasks(
            fileTasks,
            context,
            errorCollector,
            ruleExecutor
          );
          context.evict(filePath);
          onDelta?.(fileTasks.length);
          if (filePath) {
            onFileProgress?.(
              buildFileProgress(
                filePath,
                fileTasks.length,
                batchResults,
                performance.now() - fileStart,
                typeAware
              )
            );
          }
          return batchResults;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          context.evict(filePath);
          onDelta?.(fileTasks.length);
          if (filePath) {
            onFileProgress?.(
              buildFileProgress(
                filePath,
                fileTasks.length,
                [],
                performance.now() - fileStart,
                typeAware
              )
            );
          }
          errorCollector?.record(
            createInfrastructureError('IOError', {
              filePath,
              cause: `Batch execution failed: ${msg}`,
              phase: 'engine',
              recoverable: true,
            })
          );
          return [];
        }
      })
    )
  );

  return results
    .flat()
    .filter((r: RuleResult | null): r is RuleResult => r !== null);
}

/**
 * In-process syntax strategy for small/single-thread workloads using the
 * single-pass AST engine without spawning worker threads.
 */
export class InProcessSyntaxStrategy implements ExecutionStrategy {
  readonly id = 'in-process-syntax';
  readonly capabilityClasses = ['syntax'] as const;
  readonly priority = 10;

  supports(slice: ExecutionPlanSlice): boolean {
    return slice.capabilityClass === 'syntax';
  }

  async execute(
    slice: ExecutionPlanSlice,
    strategyContext: ExecutionStrategyContext
  ): Promise<ExecutionStrategyResult> {
    const start = performance.now();
    strategyContext.session.throwIfAborted();

    if (slice.tasks.length === 0) {
      return {
        strategyId: this.id,
        capabilityClass: slice.capabilityClass,
        results: [],
        parseErrors: [],
        durationMs: performance.now() - start,
      };
    }

    const concurrency = Math.max(1, strategyContext.effectiveMaxWorkers);
    debug(
      'engine',
      `Running analysis on ${slice.tasks.length} syntax-only tasks locally with batching (concurrency: ${concurrency})...`
    );

    const analysisContext = createAnalysisContext(slice.rootDir);
    try {
      const results = await executeLocalFileBatches({
        tasks: slice.tasks,
        context: analysisContext,
        concurrency,
        typeAware: false,
        errorCollector: strategyContext.options.errorCollector,
        ruleExecutor: strategyContext.options.ruleExecutor,
        signal: strategyContext.session.signal,
        onDelta: strategyContext.notifyProgress,
        onFileProgress: strategyContext.onFileProgress,
      });

      return {
        strategyId: this.id,
        capabilityClass: slice.capabilityClass,
        results,
        parseErrors: [],
        durationMs: performance.now() - start,
      };
    } finally {
      analysisContext.dispose();
    }
  }
}

export function createInProcessSyntaxStrategy(): ExecutionStrategy {
  return new InProcessSyntaxStrategy();
}
