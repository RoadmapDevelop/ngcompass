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

interface SessionState {
  readonly id: string;
  readonly controller: AbortController;
  readonly caches: Map<string, Map<unknown, unknown>>;
  readonly disposers: Array<() => void>;
  readonly externalSignal?: AbortSignal;
  readonly onExternalAbort: () => void;
  isDisposed: boolean;
}

function getOrCreateSessionCache<K, V>(
  state: SessionState,
  name: string
): Map<K, V> {
  if (state.isDisposed) {
    throw new Error(
      `Cannot access cache "${name}" on disposed AnalysisSession "${state.id}".`
    );
  }
  let cache = state.caches.get(name);
  if (!cache) {
    cache = new Map<unknown, unknown>();
    state.caches.set(name, cache);
  }
  return cache as Map<K, V>;
}

function disposeSessionState(state: SessionState): void {
  if (state.isDisposed) return;
  state.isDisposed = true;
  state.externalSignal?.removeEventListener('abort', state.onExternalAbort);

  for (let i = state.disposers.length - 1; i >= 0; i--) {
    try {
      state.disposers[i]();
    } catch {
      // Ensure every registered disposer runs even if one throws.
    }
  }
  state.disposers.length = 0;
  for (const cache of state.caches.values()) cache.clear();
  state.caches.clear();
}

function wireExternalAbort(
  controller: AbortController,
  externalSignal: AbortSignal | undefined,
  onExternalAbort: () => void
): void {
  if (!externalSignal) return;
  if (externalSignal.aborted) {
    controller.abort(externalSignal.reason);
  } else {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
}

function registerSessionDisposer(
  state: SessionState,
  disposer: () => void
): void {
  if (!state.isDisposed) {
    state.disposers.push(disposer);
    return;
  }
  try {
    disposer();
  } catch {
    // Best-effort cleanup when registering onto an already-disposed session.
  }
}

export function createAnalysisSession(
  options: AnalysisSessionOptions = {}
): AnalysisSession {
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = (): void => {
    if (!controller.signal.aborted) controller.abort(externalSignal?.reason);
  };
  wireExternalAbort(controller, externalSignal, onExternalAbort);

  const state: SessionState = {
    id: options.id ?? createSessionId(),
    controller,
    caches: new Map(),
    disposers: [],
    externalSignal,
    onExternalAbort,
    isDisposed: false,
  };

  return {
    id: state.id,
    get signal(): AbortSignal { return state.controller.signal; },
    get disposed(): boolean { return state.isDisposed; },
    getOrCreateCache: <K, V>(name: string) => getOrCreateSessionCache<K, V>(state, name),
    registerDisposer: (disposer: () => void): void => registerSessionDisposer(state, disposer),
    throwIfAborted: (): void => {
      if (state.controller.signal.aborted) throw toAbortError(state.controller.signal.reason);
    },
    abort: (reason?: unknown): void => {
      if (!state.controller.signal.aborted) state.controller.abort(reason);
    },
    dispose: (): void => disposeSessionState(state),
  };
}
