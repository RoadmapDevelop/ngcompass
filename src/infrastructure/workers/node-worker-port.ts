/**
 * @fileoverview Node.js worker_threads WorkerPort adapter (ARC-21).
 */
import { Worker } from 'node:worker_threads';
import type { WorkerJobRequest, WorkerPort } from '../../core/index.js';

export function createNodeWorkerPort(): WorkerPort {
  const activeWorkers = new Set<Worker>();

  return {
    run<TPayload = unknown, TResult = unknown>(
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

        let settled = false;
        let timeoutId: ReturnType<typeof setTimeout> | undefined;

        const cleanup = (): void => {
          activeWorkers.delete(worker);
          if (timeoutId !== undefined) clearTimeout(timeoutId);
          if (request.signal) {
            request.signal.removeEventListener('abort', onAbort);
          }
        };

        const finishResolve = (value: TResult): void => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(value);
        };

        const finishReject = (err: Error): void => {
          if (settled) return;
          settled = true;
          cleanup();
          void worker.terminate();
          reject(err);
        };

        const onAbort = (): void => {
          finishReject(new Error('Worker job aborted'));
        };

        if (request.signal) {
          request.signal.addEventListener('abort', onAbort, { once: true });
        }

        if (request.timeoutMs && request.timeoutMs > 0) {
          timeoutId = setTimeout(() => {
            finishReject(
              new Error(`Worker timed out after ${request.timeoutMs}ms`)
            );
          }, request.timeoutMs);
        }

        worker.on('message', (message: TResult) => finishResolve(message));
        worker.on('error', (err) => {
          finishReject(err instanceof Error ? err : new Error(String(err)));
        });
        worker.on('exit', (code) => {
          if (!settled && code !== 0) {
            finishReject(new Error(`Worker stopped with exit code ${code}`));
          }
        });
      });
    },
    async dispose(): Promise<void> {
      const workers = Array.from(activeWorkers);
      activeWorkers.clear();
      await Promise.all(workers.map((worker) => worker.terminate()));
    },
  };
}
