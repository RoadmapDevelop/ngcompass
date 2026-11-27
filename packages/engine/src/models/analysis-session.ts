export interface AnalysisSessionOptions {
  readonly id?: string;
  readonly signal?: AbortSignal;
}

export interface AnalysisSession {
  readonly id: string;
  readonly signal: AbortSignal;
  readonly disposed: boolean;
  getOrCreateCache<K, V>(name: string): Map<K, V>;
  registerDisposer(disposer: () => void): void;
  throwIfAborted(): void;
  abort(reason?: unknown): void;
  dispose(): void;
}
