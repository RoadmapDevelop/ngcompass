import os from 'node:os';

import {
  type AnalysisResult,
  createInfrastructureError,
  createMemoryFileSystemPort,
  debug,
  Ok,
  type Result,
  type RuleResult,
  type WorkerMessageResult,
  type WorkerTaskError,
} from '../../core/index.js';
import type { Task } from '../planning/index.js';

import { createAnalysisContext } from '../../languages/index.js';
import { calculateStats } from '../analysis/analysis-stats.js';
import { isWorkerFileProgress } from '../analysis/progress.js';
import { MIN_WORKER_COUNT, WORKER_TIMEOUT_MS } from '../constants.js';
import type { AnalysisFileProgress, RuleExecutor } from '../models/index.js';
import { executeLocalFileBatches } from '../strategies/in-process-syntax-strategy.js';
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
          this.runChunk(factory, rootDir, chunk, markWorkerComplete, signal, onFileProgress)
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

  private runChunk(
    factory: WorkerFactory,
    rootDir: string,
    chunk: Task[],
    markWorkerComplete: () => void,
    signal?: AbortSignal,
    onFileProgress?: (event: AnalysisFileProgress) => void
  ): Promise<RuleResult[]> {
    return new Promise<RuleResult[]>((resolve, reject) => {
      let settled = false;
      const worker = factory(this.workerPath, { rootDir, tasks: chunk });
      this.activeWorkers.add(worker);

      const cleanup = (): void => {
        clearTimeout(timeoutId);
        signal?.removeEventListener('abort', onAbort);
        worker.removeAllListeners();
        this.activeWorkers.delete(worker);
      };

      const fail = (error: Error, terminateWorker: boolean): void => {
        if (settled) return;
        settled = true;
        cleanup();
        markWorkerComplete();
        if (terminateWorker) void worker.terminate();
        reject(error);
      };

      const onAbort = (): void => {
        const reason = signal?.reason;
        const err =
          reason instanceof Error
            ? reason
            : new Error(reason ? String(reason) : 'Worker execution aborted');
        fail(err, true);
      };

      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });

      const timeoutId = setTimeout(() => {
        fail(
          new Error(`Worker timed out after ${this.timeoutMs / 1000}s`),
          true
        );
      }, this.timeoutMs);

      worker.on('message', (msg: WorkerMessageResult) => {
        if (isWorkerFileProgress(msg)) {
          onFileProgress?.(msg);
          return;
        }
        if (settled) return;
        settled = true;
        cleanup();
        if (msg.errors && msg.errors.length > 0) {
          msg.errors.forEach((e: WorkerTaskError) => {
            debug('workers', `Worker failed task ${e.task.taskId}: ${e.error}`);
          });
        }
        markWorkerComplete();
        resolve(msg.results);
      });

      worker.on('error', (err) => {
        fail(err instanceof Error ? err : new Error(String(err)), false);
      });

      worker.on('exit', (code) => {
        if (settled || code === 0) return;
        const infraErr = createInfrastructureError('WorkerCrash', {
          cause: `Worker exited with code ${code}`,
          phase: 'engine',
          recoverable: true,
          details: { exitCode: code },
        });
        debug('workers', `Worker crashed: ${infraErr.cause}`);
        fail(new Error(infraErr.cause), false);
      });
    });
  }
}

export function createWorkerPool(options: WorkerPoolOptions): WorkerPool {
  return new WorkerPool(options);
}

export async function runAnalysisParallel(
  tasks: ReadonlyArray<Task>,
  rootDir: string,
  startTime: number,
  maxWorkers?: number,
  concurrency?: number,
  onFileProgress?: (event: AnalysisFileProgress) => void,
  injectedWorkerPath?: string,
  ruleExecutor?: RuleExecutor,
  signal?: AbortSignal
): Promise<Result<AnalysisResult>> {
  const workerCount =
    maxWorkers ?? Math.max(MIN_WORKER_COUNT, os.cpus().length);

  if (!injectedWorkerPath) {
    debug('workers', 'Execution worker not found, falling back to local execution.');
    return runLocalFallback(
      tasks, rootDir, startTime, concurrency ?? workerCount, onFileProgress, ruleExecutor, signal
    );
  }

  const pool = createWorkerPool({ workerPath: injectedWorkerPath, maxWorkers: workerCount });
  try {
    const successful = await pool.execute({ rootDir, tasks, signal, onFileProgress });
    return Ok({ results: successful, parseErrors: [], stats: calculateStats(successful, startTime) });
  } catch (error) {
    if (signal?.aborted) throw error;
    const message = error instanceof Error ? error.message : String(error);
    debug('workers', `Worker execution failed, retrying locally with one file batch at a time: ${message}`);
    return runLocalFallback(tasks, rootDir, startTime, 1, onFileProgress, ruleExecutor, signal);
  } finally {
    await pool.dispose();
  }
}

const runLocalFallback = async (
  tasks: ReadonlyArray<Task>,
  rootDir: string,
  startTime: number,
  concurrency: number,
  onFileProgress?: (event: AnalysisFileProgress) => void,
  ruleExecutor?: RuleExecutor,
  signal?: AbortSignal
): Promise<Result<AnalysisResult>> => {
  const context = createAnalysisContext(rootDir, createMemoryFileSystemPort());
  try {
    const successful = await executeLocalFileBatches({
      tasks,
      context,
      concurrency,
      typeAware: false,
      ruleExecutor,
      signal,
      onFileProgress,
    });
    return Ok({
      results: successful,
      parseErrors: [],
      stats: calculateStats(successful, startTime),
    });
  } finally {
    context.dispose();
  }
};
