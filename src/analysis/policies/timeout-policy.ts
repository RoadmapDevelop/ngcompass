export const DEFAULT_TYPE_AWARE_CHILD_TIMEOUT_MS = 10 * 60 * 1000;
const TYPE_AWARE_FIRST_FILE_TIMEOUT_MS = 30 * 1000;
const TYPE_AWARE_MAX_FILE_TIMEOUT_MS = 30 * 1000;
const TYPE_AWARE_MIN_FILE_TIMEOUT_MS = 1000;
const TYPE_AWARE_FILE_TIMEOUT_MULTIPLIER = 8;

export interface Watchdog {
  arm(budgetMs: number, onTimeout: () => void): void;
  disarm(): void;
}

export interface TimeoutPolicyOptions {
  readonly explicitFileTimeoutMs?: number;
  readonly childBuildTimeoutMs?: number;
}

export interface TimeoutPolicy {
  readonly childBuildTimeoutMs: number;
  computeFileBudgetMs(observedFiles: number, maxObservedMs: number): number;
  createWatchdog(): Watchdog;
}

/**
 * Computes the adaptive per-file timeout budget used by type-aware workers.
 * Honors explicit timeouts verbatim; otherwise gives a cold-start grace period
 * and adapts within [1s, 30s] based on observed file latency.
 */
export function computeAdaptiveFileBudget(
  explicitMs: number | undefined,
  observedFiles: number,
  maxObservedMs: number
): number {
  if (explicitMs !== undefined) return explicitMs;
  if (observedFiles === 0) return TYPE_AWARE_FIRST_FILE_TIMEOUT_MS;
  const adaptive = maxObservedMs * TYPE_AWARE_FILE_TIMEOUT_MULTIPLIER;
  return Math.min(
    TYPE_AWARE_MAX_FILE_TIMEOUT_MS,
    Math.max(TYPE_AWARE_MIN_FILE_TIMEOUT_MS, adaptive)
  );
}

export function createWatchdog(): Watchdog {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const disarm = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const arm = (budgetMs: number, onTimeout: () => void): void => {
    disarm();
    timer = setTimeout(() => {
      timer = undefined;
      onTimeout();
    }, budgetMs);
  };

  return { arm, disarm };
}

export function createTimeoutPolicy(
  options: TimeoutPolicyOptions = {}
): TimeoutPolicy {
  const childBuildTimeoutMs =
    options.childBuildTimeoutMs ?? DEFAULT_TYPE_AWARE_CHILD_TIMEOUT_MS;
  return {
    childBuildTimeoutMs,
    computeFileBudgetMs(observedFiles, maxObservedMs) {
      return computeAdaptiveFileBudget(
        options.explicitFileTimeoutMs,
        observedFiles,
        maxObservedMs
      );
    },
    createWatchdog,
  };
}

export async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  const watchdog = createWatchdog();
  try {
    return await new Promise<T>((resolve, reject) => {
      watchdog.arm(timeoutMs, () => reject(new Error(timeoutMessage)));
      operation().then(resolve, reject);
    });
  } finally {
    watchdog.disarm();
  }
}
