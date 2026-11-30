import os from 'node:os';
import {
  type AnalysisResult,
  createMemoryFileSystemPort,
  debug,
  Ok,
  type Result,
  type RuleResult,
} from '../../core/index.js';
import type { Task } from '../planning/index.js';
import { createAnalysisContext } from '../../languages/index.js';
import { calculateStats } from '../analysis/analysis-stats.js';
import { MIN_WORKER_COUNT, WORKER_TIMEOUT_MS } from '../constants.js';
import type { AnalysisFileProgress, RuleExecutor } from '../models/index.js';
import { executeLocalFileBatches } from '../strategies/in-process-syntax-strategy.js';
import {
  attachChunkWorkerListeners,
  type RunChunkParams,
} from './worker-chunk-runner.js';
import {
  distributeTasks,
  type WorkerFactory,
  type WorkerLike,
  type WorkerPoolOptions,
  type WorkerPoolRunOptions,
} from './worker-task-distribution.js';

export * from './worker-task-distribution.js';

/**
 * Standalone worker-thread pool managing deterministic chunk distribution,
 * timeout isolation, AbortSignal cancellation, and explicit listener cleanup.
 */
export class WorkerPool {
  private readonly activeWorkers = new Set<WorkerLike>();
  private readonly workerCount: number;
  private readonly timeoutMs: number;
  private readonly workerPath: string;
  private readonly workerFactory?: WorkerFactory;

  constructor(options: WorkerPoolOptions) {
    this.workerPath = options.workerPath;
    this.workerCount = Math.max(
      1,
      options.maxWorkers ?? Math.max(MIN_WORKER_COUNT, os.cpus().length)
    );
    this.timeoutMs = options.timeoutMs ?? WORKER_TIMEOUT_MS;
    this.workerFactory = options.workerFactory;
  }

  async execute(options: WorkerPoolRunOptions): Promise<RuleResult[]> {
    const { rootDir, tasks, signal, onFileProgress } = options;
    if (tasks.length === 0) return [];
    if (signal?.aborted) {
      throw signal.reason ?? new Error('Worker pool execution aborted');
    }

    const factory = await this.resolveWorkerFactory();
    const chunks = distributeTasks(tasks, this.workerCount).filter(
      (chunk) => chunk.length > 0
    );

    let completedWorkers = 0;
    const markWorkerComplete = (): void => {
      completedWorkers++;
      debug('workers', `Worker progress: ${completedWorkers}/${chunks.length} complete`);
    };

    try {
      const chunkResults = await Promise.all(
        chunks.map((chunk) =>
          this.runChunk({
            factory,
            rootDir,
            chunk,
            markWorkerComplete,
            signal,
            onFileProgress,
          })
        )
      );
      return chunkResults.flat();
    } catch (error) {
      await this.dispose();
      throw error;
    }
  }

  async dispose(): Promise<void> {
    const workers = Array.from(this.activeWorkers);
    this.activeWorkers.clear();
    await Promise.allSettled(
      workers.map((worker) => {
        worker.removeAllListeners();
        return worker.terminate();
      })
    );
  }

  private async resolveWorkerFactory(): Promise<WorkerFactory> {
    if (this.workerFactory) return this.workerFactory;
    const { Worker } = await import('node:worker_threads');
    return (workerPath, workerData) =>
      new Worker(workerPath, { workerData }) as unknown as WorkerLike;
  }

  private runChunk(params: RunChunkParams): Promise<RuleResult[]> {
    return new Promise<RuleResult[]>((resolve, reject) => {
      const worker = params.factory(this.workerPath, {
        rootDir: params.rootDir,
        tasks: params.chunk,
      });
      this.activeWorkers.add(worker);
      attachChunkWorkerListeners(worker, {
        activeWorkers: this.activeWorkers,
        timeoutMs: this.timeoutMs,
        params,
        resolve,
        reject,
      });
    });
  }
}

export function createWorkerPool(options: WorkerPoolOptions): WorkerPool {
  return new WorkerPool(options);
}

export interface RunAnalysisParallelOptions {
  readonly maxWorkers?: number;
  readonly concurrency?: number;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
  readonly injectedWorkerPath?: string;
  readonly ruleExecutor?: RuleExecutor;
  readonly signal?: AbortSignal;
}

interface LocalFallbackParams {
  readonly tasks: ReadonlyArray<Task>;
  readonly rootDir: string;
  readonly startTime: number;
  readonly concurrency: number;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
  readonly ruleExecutor?: RuleExecutor;
  readonly signal?: AbortSignal;
}

const runLocalFallback = async (
  params: LocalFallbackParams
): Promise<Result<AnalysisResult>> => {
  const context = createAnalysisContext(params.rootDir, createMemoryFileSystemPort());
  try {
    const successful = await executeLocalFileBatches({
      tasks: params.tasks,
      context,
      concurrency: params.concurrency,
      typeAware: false,
      ruleExecutor: params.ruleExecutor,
      signal: params.signal,
      onFileProgress: params.onFileProgress,
    });
    return Ok({
      results: successful,
      parseErrors: [],
      stats: calculateStats(successful, params.startTime),
    });
  } finally {
    context.dispose();
  }
};

async function executeWithPool(params: {
  readonly workerPath: string;
  readonly workerCount: number;
  readonly rootDir: string;
  readonly tasks: ReadonlyArray<Task>;
  readonly options: RunAnalysisParallelOptions & { readonly startTime: number };
  readonly onFallback: () => Promise<Result<AnalysisResult>>;
}): Promise<Result<AnalysisResult>> {
  const { workerPath, workerCount, rootDir, tasks, options, onFallback } = params;
  const pool = createWorkerPool({ workerPath, maxWorkers: workerCount });
  try {
    const successful = await pool.execute({
      rootDir,
      tasks,
      signal: options.signal,
      onFileProgress: options.onFileProgress,
    });
    return Ok({
      results: successful,
      parseErrors: [],
      stats: calculateStats(successful, options.startTime),
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    const message = error instanceof Error ? error.message : String(error);
    debug('workers', `Worker execution failed, retrying locally with one file batch at a time: ${message}`);
    return onFallback();
  } finally {
    await pool.dispose();
  }
}

export async function runAnalysisParallel(
  tasks: ReadonlyArray<Task>,
  rootDir: string,
  options: RunAnalysisParallelOptions & { readonly startTime: number }
): Promise<Result<AnalysisResult>> {
  const workerCount =
    options.maxWorkers ?? Math.max(MIN_WORKER_COUNT, os.cpus().length);
  const fallback = (concurrency: number): Promise<Result<AnalysisResult>> =>
    runLocalFallback({
      tasks,
      rootDir,
      startTime: options.startTime,
      concurrency,
      onFileProgress: options.onFileProgress,
      ruleExecutor: options.ruleExecutor,
      signal: options.signal,
    });

  if (!options.injectedWorkerPath) {
    debug('workers', 'Execution worker not found, falling back to local execution.');
    return fallback(options.concurrency ?? workerCount);
  }

  return executeWithPool({
    workerPath: options.injectedWorkerPath,
    workerCount,
    rootDir,
    tasks,
    options,
    onFallback: () => fallback(1),
  });
}
