export type ChunkRecoveryDecision =
  | { readonly kind: 'abort' }
  | { readonly kind: 'done' }
  | { readonly kind: 'retry-remaining' }
  | { readonly kind: 'quarantine-first'; readonly filePath: string };

export interface ChunkRecoveryContext {
  readonly aborted: boolean;
  readonly fileConcurrency: number;
  readonly madeProgress: boolean;
  readonly remainingFiles: ReadonlyArray<string>;
}

export interface RetryExecutionOptions {
  readonly maxAttempts: number;
  readonly signal?: AbortSignal;
  readonly shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export interface RetryPolicy {
  readonly maxAttempts: number;
  decideChunkRecovery(context: ChunkRecoveryContext): ChunkRecoveryDecision;
  execute<T>(
    operation: (attempt: number) => Promise<T>,
    options?: Partial<RetryExecutionOptions>
  ): Promise<T>;
}

/**
 * Decides how a type-aware chunk should recover after a child failure:
 * - aborts immediately when cancelled;
 * - retries remaining files when concurrent execution made progress;
 * - quarantines the first remaining file when single-file or zero progress occurred.
 */
export function decideChunkRecovery(
  context: ChunkRecoveryContext
): ChunkRecoveryDecision {
  if (context.aborted) return { kind: 'abort' };
  if (context.remainingFiles.length === 0) return { kind: 'done' };
  if (context.fileConcurrency === 1 || !context.madeProgress) {
    return { kind: 'quarantine-first', filePath: context.remainingFiles[0] };
  }
  return { kind: 'retry-remaining' };
}

export async function executeWithRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryExecutionOptions
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts);
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (options.signal?.aborted) {
      throw options.signal.reason ?? new Error('Operation aborted');
    }
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      if (options.signal?.aborted) throw error;
      const canRetry =
        attempt < maxAttempts &&
        (options.shouldRetry ? options.shouldRetry(error, attempt) : true);
      if (!canRetry) throw error;
    }
  }

  throw lastError;
}

export function createRetryPolicy(maxAttempts = 2): RetryPolicy {
  const normalizedMax = Math.max(1, maxAttempts);
  return {
    maxAttempts: normalizedMax,
    decideChunkRecovery,
    execute(operation, overrides = {}) {
      return executeWithRetry(operation, {
        maxAttempts: overrides.maxAttempts ?? normalizedMax,
        signal: overrides.signal,
        shouldRetry: overrides.shouldRetry,
      });
    },
  };
}
