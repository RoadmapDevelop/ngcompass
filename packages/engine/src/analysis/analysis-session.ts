/**
 * @fileoverview Per-run AnalysisSession owning ephemeral caches and AbortSignal lifecycle (ARC-15).
 *
 * Scopes all transient per-run maps/resources to a single analysis execution so
 * concurrent runs never cross-contaminate and memory is released on dispose().
 */
import type {
  AnalysisSession,
  AnalysisSessionOptions,
} from '../models/index.js';

export type {
  AnalysisSession,
  AnalysisSessionOptions,
} from '../models/index.js';

function createSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function toAbortError(reason: unknown): Error {
  if (reason instanceof Error) return reason;
  const detail = reason !== undefined ? `: ${String(reason)}` : '';
  const error = new Error(`Analysis session aborted${detail}`);
  error.name = 'AbortError';
  return error;
}

export function createAnalysisSession(
  options: AnalysisSessionOptions = {}
): AnalysisSession {
  const id = options.id ?? createSessionId();
  const controller = new AbortController();
  const caches = new Map<string, Map<unknown, unknown>>();
  const disposers: Array<() => void> = [];
  let isDisposed = false;

  const externalSignal = options.signal;
  const onExternalAbort = (): void => {
    if (!controller.signal.aborted) {
      controller.abort(externalSignal?.reason);
    }
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    id,
    get signal(): AbortSignal {
      return controller.signal;
    },
    get disposed(): boolean {
      return isDisposed;
    },
    getOrCreateCache<K, V>(name: string): Map<K, V> {
      if (isDisposed) {
        throw new Error(
          `Cannot access cache "${name}" on disposed AnalysisSession "${id}".`
        );
      }
      let cache = caches.get(name);
      if (!cache) {
        cache = new Map<unknown, unknown>();
        caches.set(name, cache);
      }
      return cache as Map<K, V>;
    },
    registerDisposer(disposer: () => void): void {
      if (isDisposed) {
        try {
          disposer();
        } catch {
          // Best-effort cleanup when registering onto an already-disposed session.
        }
        return;
      }
      disposers.push(disposer);
    },
    throwIfAborted(): void {
      if (controller.signal.aborted) {
        throw toAbortError(controller.signal.reason);
      }
    },
    abort(reason?: unknown): void {
      if (!controller.signal.aborted) {
        controller.abort(reason);
      }
    },
    dispose(): void {
      if (isDisposed) return;
      isDisposed = true;

      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }

      for (let i = disposers.length - 1; i >= 0; i--) {
        try {
          disposers[i]();
        } catch {
          // Ensure every registered disposer runs even if one throws.
        }
      }
      disposers.length = 0;

      for (const cache of caches.values()) {
        cache.clear();
      }
      caches.clear();
    },
  };
}
