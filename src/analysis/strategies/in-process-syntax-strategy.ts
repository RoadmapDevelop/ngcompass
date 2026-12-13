import {
  createMemoryFileSystemPort,
  debug,
  type InfrastructureErrorCollector,
  type RuleResult,
} from '../../core/index.js';
import { groupTasksByFile, type Task } from '../planning/index.js';
import pLimit from 'p-limit';

import { createAnalysisContext } from '../../languages/index.js';
import { buildFileProgress } from '../analysis/progress.js';
import { executeBatchedTasks } from '../execution/runner.js';
import type {
  AnalysisContext,
  AnalysisFileProgress,
  RuleExecutor,
} from '../models/index.js';
import { createFailureIsolationPolicy } from '../policies/index.js';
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

async function executeSingleFileBatch(
  fileTasks: ReadonlyArray<Task>,
  options: LocalBatchExecutionOptions,
  isolation: ReturnType<typeof createFailureIsolationPolicy>
): Promise<RuleResult[]> {
  const { context, typeAware = false, errorCollector, ruleExecutor, signal, onDelta, onFileProgress } = options;
  if (signal?.aborted) throw signal.reason ?? new Error('Analysis aborted');

  const filePath = fileTasks[0]?.filePath;
  const fileStart = performance.now();
  try {
    const batchResults = await executeBatchedTasks(fileTasks, context, { errorCollector, ruleExecutor });
    context.evict(filePath);
    onDelta?.(fileTasks.length);
    if (filePath) {
      onFileProgress?.(
        buildFileProgress({ filePath, taskCount: fileTasks.length, results: batchResults, duration: performance.now() - fileStart, typeAware })
      );
    }
    return batchResults;
  } catch (e) {
    context.evict(filePath);
    onDelta?.(fileTasks.length);
    if (filePath) {
      onFileProgress?.(
        buildFileProgress({ filePath, taskCount: fileTasks.length, results: [], duration: performance.now() - fileStart, typeAware })
      );
    }
    isolation.recordBatchFailure(filePath, e);
    return [];
  }
}

/**
 * Executes file-grouped task batches in-process against a supplied AnalysisContext,
 * preserving single-pass AST sharing per file and deterministic eviction/cleanup.
 */
export async function executeLocalFileBatches(
  options: LocalBatchExecutionOptions
): Promise<RuleResult[]> {
  const tasksByFile = groupTasksByFile(options.tasks);
  debug('engine', `Grouped ${options.tasks.length} tasks into ${tasksByFile.size} file batches`);

  const isolation = createFailureIsolationPolicy({ errorCollector: options.errorCollector });
  const limit = pLimit(Math.max(1, options.concurrency));
  const results = await Promise.all(
    Array.from(tasksByFile.values()).map((fileTasks) =>
      limit(() => executeSingleFileBatch(fileTasks, options, isolation))
    )
  );
  return results.flat().filter((r: RuleResult | null): r is RuleResult => r !== null);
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
    if (slice.tasks.length === 0) return this.buildResult(slice, [], start);

    const concurrency = Math.max(1, strategyContext.effectiveMaxWorkers);
    debug(
      'engine',
      `Running analysis on ${slice.tasks.length} syntax-only tasks locally with batching (concurrency: ${concurrency})...`
    );

    const analysisContext = createAnalysisContext(
      slice.rootDir,
      strategyContext.options.fileSystem ?? createMemoryFileSystemPort()
    );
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
      return this.buildResult(slice, results, start);
    } finally {
      analysisContext.dispose();
    }
  }

  private buildResult(
    slice: ExecutionPlanSlice,
    results: ReadonlyArray<RuleResult>,
    start: number
  ): ExecutionStrategyResult {
    return {
      strategyId: this.id,
      capabilityClass: slice.capabilityClass,
      results,
      parseErrors: [],
      durationMs: performance.now() - start,
    };
  }
}

export function createInProcessSyntaxStrategy(): ExecutionStrategy {
  return new InProcessSyntaxStrategy();
}
