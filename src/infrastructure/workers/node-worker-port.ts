/**
 * @fileoverview Node.js worker_threads WorkerPort adapter (ARC-21).
 */
import { Worker } from 'node:worker_threads';
import type { WorkerJobRequest, WorkerPort } from '../../core/index.js';

interface WorkerSettlement<TResult> {
  readonly resolve: (value: TResult) => void;
  readonly reject: (err: Error) => void;
}

interface WorkerHandlerParams<TPayload, TResult> {
  readonly activeWorkers: Set<Worker>;
  readonly request: WorkerJobRequest<TPayload>;
  readonly settlement: WorkerSettlement<TResult>;
}

function createWorkerLifecycle<TPayload, TResult>(
  worker: Worker,
  params: WorkerHandlerParams<TPayload, TResult>,
  onCleanup: () => void
) {
  let settled = false;

  const finishResolve = (value: TResult): void => {
    if (settled) return;
    settled = true;
    onCleanup();
    params.settlement.resolve(value);
  };

  const finishReject = (err: Error): void => {
    if (settled) return;
    settled = true;
    onCleanup();
    void worker.terminate();
    params.settlement.reject(err);
  };

  return { finishResolve, finishReject, isSettled: (): boolean => settled };
}

function attachWorkerHandlers<TPayload, TResult>(
  worker: Worker,
  params: WorkerHandlerParams<TPayload, TResult>
): void {
  const { activeWorkers, request } = params;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const onAbort = (): void => lifecycle.finishReject(new Error('Worker job aborted'));

  const lifecycle = createWorkerLifecycle(worker, params, () => {
    activeWorkers.delete(worker);
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    request.signal?.removeEventListener('abort', onAbort);
  });

  request.signal?.addEventListener('abort', onAbort, { once: true });
  if (request.timeoutMs && request.timeoutMs > 0) {
    timeoutId = setTimeout(
      () => lifecycle.finishReject(new Error(`Worker timed out after ${request.timeoutMs}ms`)),
      request.timeoutMs
    );
  }

  worker.on('message', (message: TResult) => lifecycle.finishResolve(message));
  worker.on('error', (err) =>
    lifecycle.finishReject(err instanceof Error ? err : new Error(String(err)))
  );
  worker.on('exit', (code) => {
    if (!lifecycle.isSettled() && code !== 0) {
      lifecycle.finishReject(new Error(`Worker stopped with exit code ${code}`));
    }
  });
}

function runWorkerJob<TPayload, TResult>(
  activeWorkers: Set<Worker>,
  request: WorkerJobRequest<TPayload>
): Promise<TResult> {
  if (request.signal?.aborted) {
    return Promise.reject(new Error('Worker job aborted before start'));
  }

  return new Promise<TResult>((resolve, reject) => {
    const worker = new Worker(request.workerPath, {
      workerData: request.payload,
    });
    activeWorkers.add(worker);
    attachWorkerHandlers(worker, {
      activeWorkers,
      request,
      settlement: { resolve, reject },
    });
  });
}

export function createNodeWorkerPort(): WorkerPort {
  const activeWorkers = new Set<Worker>();

  return {
    run: <TPayload = unknown, TResult = unknown>(
      request: WorkerJobRequest<TPayload>
    ): Promise<TResult> => runWorkerJob(activeWorkers, request),
    async dispose(): Promise<void> {
      const workers = Array.from(activeWorkers);
      activeWorkers.clear();
      await Promise.all(workers.map((worker) => worker.terminate()));
    },
  };
}
