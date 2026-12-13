/**
 * @fileoverview Minimal worker execution boundary port (ARC-21).
 */

export interface WorkerJobRequest<TPayload = unknown> {
  readonly workerPath: string;
  readonly payload: TPayload;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export interface WorkerPort {
  run<TPayload = unknown, TResult = unknown>(
    request: WorkerJobRequest<TPayload>
  ): Promise<TResult>;
  dispose?(): Promise<void> | void;
}
