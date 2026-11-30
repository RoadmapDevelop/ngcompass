import {
  createMemoryFileSystemPort,
  debug,
  type RuleResult,
} from '../../core/index.js';

import { createAnalysisContext } from '../../languages/index.js';
import {
  createWorkerPool,
  type WorkerFactory,
} from '../execution/worker-pool.js';
import type {
  ExecutionPlanSlice,
  ExecutionStrategy,
  ExecutionStrategyContext,
  ExecutionStrategyResult,
} from './contracts.js';
import { executeLocalFileBatches } from './in-process-syntax-strategy.js';

export interface WorkerSyntaxStrategyOptions {
  readonly workerFactory?: WorkerFactory;
  readonly timeoutMs?: number;
}

/**
 * Parallel syntax-only execution strategy backed by WorkerPool with deterministic
 * task distribution and automatic single-concurrency local fallback on worker failure.
 */
export class WorkerSyntaxStrategy implements ExecutionStrategy {
  readonly id = 'worker-syntax';
  readonly capabilityClasses = ['syntax'] as const;
  readonly priority = 20;

  private readonly workerFactory?: WorkerFactory;
  private readonly timeoutMs?: number;

  constructor(options: WorkerSyntaxStrategyOptions = {}) {
    this.workerFactory = options.workerFactory;
    this.timeoutMs = options.timeoutMs;
  }

  supports(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): boolean {
    return (
      slice.capabilityClass === 'syntax' &&
      slice.tasks.length > context.parallelThreshold
    );
  }

  async execute(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): Promise<ExecutionStrategyResult> {
    const start = performance.now();
    context.session.throwIfAborted();
    if (slice.tasks.length === 0) return this.buildResult([], start);

    const workerPath = context.options.executionWorkerPath;
    if (!workerPath) {
      debug('workers', 'Execution worker not found, falling back to local execution.');
      const localResults = await this.runLocalFallback(
        slice,
        context,
        context.effectiveMaxWorkers
      );
      return this.buildResult(localResults, start);
    }

    debug(
      'engine',
      `Running analysis on ${slice.tasks.length} syntax-only tasks using workers (max: ${context.effectiveMaxWorkers})...`
    );
    const results = await this.executeInWorkerPool(workerPath, slice, context);
    return this.buildResult(results, start);
  }

  private async executeInWorkerPool(
    workerPath: string,
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): Promise<RuleResult[]> {
    const pool = createWorkerPool({
      workerPath,
      maxWorkers: context.effectiveMaxWorkers,
      timeoutMs: this.timeoutMs,
      workerFactory: this.workerFactory,
    });
    try {
      const results = await pool.execute({
        rootDir: slice.rootDir,
        tasks: slice.tasks,
        signal: context.session.signal,
        onFileProgress: context.onFileProgress,
      });
      context.notifyProgress?.(slice.tasks.length);
      return results;
    } catch (error) {
      if (context.session.signal.aborted) throw error;
      const message = error instanceof Error ? error.message : String(error);
      debug('workers', `Worker execution failed, retrying locally with one file batch at a time: ${message}`);
      return this.runLocalFallback(slice, context, 1);
    } finally {
      await pool.dispose();
    }
  }

  private async runLocalFallback(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext,
    concurrency: number
  ): Promise<RuleResult[]> {
    const analysisContext = createAnalysisContext(
      slice.rootDir,
      context.options.fileSystem ?? createMemoryFileSystemPort()
    );
    try {
      return await executeLocalFileBatches({
        tasks: slice.tasks,
        context: analysisContext,
        concurrency,
        typeAware: false,
        errorCollector: context.options.errorCollector,
        ruleExecutor: context.options.ruleExecutor,
        signal: context.session.signal,
        onDelta: context.notifyProgress,
        onFileProgress: context.onFileProgress,
      });
    } finally {
      analysisContext.dispose();
    }
  }

  private buildResult(
    results: ReadonlyArray<RuleResult>,
    start: number
  ): ExecutionStrategyResult {
    return {
      strategyId: this.id,
      capabilityClass: 'syntax',
      results,
      parseErrors: [],
      durationMs: performance.now() - start,
    };
  }
}

export function createWorkerSyntaxStrategy(
  options?: WorkerSyntaxStrategyOptions
): ExecutionStrategy {
  return new WorkerSyntaxStrategy(options);
}
