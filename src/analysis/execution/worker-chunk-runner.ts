/** @fileoverview Worker-thread chunk listener and settlement helpers for WorkerPool. */
import {
  createInfrastructureError,
  debug,
  type RuleResult,
  type WorkerMessageResult,
  type WorkerTaskError,
} from '../../core/index.js';
import type { Task } from '../planning/index.js';
import { isWorkerFileProgress } from '../analysis/progress.js';
import type { AnalysisFileProgress } from '../models/index.js';
import type { WorkerFactory, WorkerLike } from './worker-task-distribution.js';

export interface RunChunkParams {
  readonly factory: WorkerFactory;
  readonly rootDir: string;
  readonly chunk: Task[];
  readonly markWorkerComplete: () => void;
  readonly signal?: AbortSignal;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
}

export interface ChunkListenerContext {
  readonly activeWorkers: Set<WorkerLike>;
  readonly timeoutMs: number;
  readonly params: RunChunkParams;
  readonly resolve: (results: RuleResult[]) => void;
  readonly reject: (error: Error) => void;
}

function toAbortReasonError(signal: AbortSignal | undefined): Error {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  return new Error(reason ? String(reason) : 'Worker execution aborted');
}

function createChunkSettlement(
  worker: WorkerLike,
  ctx: ChunkListenerContext,
  cleanup: () => void
) {
  let settled = false;
  const fail = (error: Error, terminateWorker: boolean): void => {
    if (settled) return;
    settled = true;
    cleanup();
    ctx.params.markWorkerComplete();
    if (terminateWorker) void worker.terminate();
    ctx.reject(error);
  };
  const succeed = (msg: WorkerMessageResult): void => {
    if (settled) return;
    settled = true;
    cleanup();
    msg.errors?.forEach((e: WorkerTaskError) =>
      debug('workers', `Worker failed task ${e.task.taskId}: ${e.error}`)
    );
    ctx.params.markWorkerComplete();
    ctx.resolve(msg.results);
  };
  return { fail, succeed, isSettled: (): boolean => settled };
}

function bindWorkerEvents(
  worker: WorkerLike,
  settlement: ReturnType<typeof createChunkSettlement>,
  onFileProgress?: (event: AnalysisFileProgress) => void
): void {
  worker.on('message', (msg: WorkerMessageResult) => {
    if (isWorkerFileProgress(msg)) onFileProgress?.(msg);
    else settlement.succeed(msg);
  });
  worker.on('error', (err) =>
    settlement.fail(err instanceof Error ? err : new Error(String(err)), false)
  );
  worker.on('exit', (code) => {
    if (settlement.isSettled() || code === 0) return;
    const infraErr = createInfrastructureError('WorkerCrash', {
      cause: `Worker exited with code ${code}`,
      phase: 'engine',
      recoverable: true,
      details: { exitCode: code },
    });
    debug('workers', `Worker crashed: ${infraErr.cause}`);
    settlement.fail(new Error(infraErr.cause), false);
  });
}

export function attachChunkWorkerListeners(
  worker: WorkerLike,
  ctx: ChunkListenerContext
): void {
  const { signal, onFileProgress } = ctx.params;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const onAbort = (): void => settlement.fail(toAbortReasonError(signal), true);

  const settlement = createChunkSettlement(worker, ctx, () => {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);
    worker.removeAllListeners();
    ctx.activeWorkers.delete(worker);
  });

  if (signal?.aborted) {
    onAbort();
    return;
  }
  signal?.addEventListener('abort', onAbort, { once: true });
  timeoutId = setTimeout(
    () =>
      settlement.fail(
        new Error(`Worker timed out after ${ctx.timeoutMs / 1000}s`),
        true
      ),
    ctx.timeoutMs
  );

  bindWorkerEvents(worker, settlement, onFileProgress);
}
