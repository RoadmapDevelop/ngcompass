import type { AnalysisFileProgress } from '../models/index.js';

export type AnalysisProgressEvent =
  | {
      readonly kind: 'task-progress';
      readonly completed: number;
      readonly total: number;
    }
  | {
      readonly kind: 'file-progress';
      readonly event: AnalysisFileProgress;
    }
  | {
      readonly kind: 'notice';
      readonly message: string;
    }
  | {
      readonly kind: 'file-skipped';
      readonly filePath: string;
    }
  | {
      readonly kind: 'stage-start';
      readonly stage: string;
    }
  | {
      readonly kind: 'stage-complete';
      readonly stage: string;
      readonly durationMs: number;
    };

export type ProgressEventListener = (event: AnalysisProgressEvent) => void;

export interface ProgressPublisherOptions {
  readonly totalTasks: number;
  readonly initialCompleted?: number;
  readonly onProgress?: (completed: number, total: number) => void;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
  readonly onNotice?: (message: string) => void;
  readonly onFileSkipped?: (filePath: string) => void;
  readonly onEvent?: ProgressEventListener;
}

export interface ProgressPublisher {
  readonly totalTasks: number;
  readonly completedTasks: number;
  advance(delta: number): void;
  emitFileProgress(event: AnalysisFileProgress): void;
  emitNotice(message: string): void;
  emitFileSkipped(filePath: string): void;
  startStage(stage: string): void;
  completeStage(stage: string, durationMs: number): void;
  subscribe(listener: ProgressEventListener): () => void;
}

interface ProgressState {
  readonly totalTasks: number;
  completedTasks: number;
  readonly options: ProgressPublisherOptions;
  readonly listeners: Set<ProgressEventListener>;
}

function createProgressState(
  options: ProgressPublisherOptions
): ProgressState {
  const totalTasks = Math.max(0, options.totalTasks);
  const completedTasks = Math.min(
    Math.max(0, options.initialCompleted ?? 0),
    totalTasks
  );
  const listeners = new Set<ProgressEventListener>();
  if (options.onEvent) listeners.add(options.onEvent);
  return { totalTasks, completedTasks, options, listeners };
}

function dispatchProgressEvent(
  state: ProgressState,
  event: AnalysisProgressEvent
): void {
  for (const listener of state.listeners) {
    listener(event);
  }
}

function emitTaskProgress(state: ProgressState): void {
  state.options.onProgress?.(state.completedTasks, state.totalTasks);
  dispatchProgressEvent(state, {
    kind: 'task-progress',
    completed: state.completedTasks,
    total: state.totalTasks,
  });
}

function advanceProgress(state: ProgressState, delta: number): void {
  if (delta <= 0) return;
  state.completedTasks = Math.min(state.completedTasks + delta, state.totalTasks);
  emitTaskProgress(state);
}

function subscribeListener(
  state: ProgressState,
  listener: ProgressEventListener
): () => void {
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

/**
 * Structured, I/O-free progress publisher for the analysis kernel.
 * Keeps stderr spinners/progress bars strictly in the CLI adapter while preserving
 * full backward compatibility with legacy AnalysisOptions callbacks.
 */
export function createProgressPublisher(
  options: ProgressPublisherOptions
): ProgressPublisher {
  const state = createProgressState(options);
  if (state.completedTasks > 0) emitTaskProgress(state);

  return {
    get totalTasks(): number {
      return state.totalTasks;
    },
    get completedTasks(): number {
      return state.completedTasks;
    },
    advance: (delta) => advanceProgress(state, delta),
    emitFileProgress: (event) => {
      options.onFileProgress?.(event);
      dispatchProgressEvent(state, { kind: 'file-progress', event });
    },
    emitNotice: (message) => {
      options.onNotice?.(message);
      dispatchProgressEvent(state, { kind: 'notice', message });
    },
    emitFileSkipped: (filePath) => {
      options.onFileSkipped?.(filePath);
      dispatchProgressEvent(state, { kind: 'file-skipped', filePath });
    },
    startStage: (stage) =>
      dispatchProgressEvent(state, { kind: 'stage-start', stage }),
    completeStage: (stage, durationMs) =>
      dispatchProgressEvent(state, {
        kind: 'stage-complete',
        stage,
        durationMs,
      }),
    subscribe: (listener) => subscribeListener(state, listener),
  };
}
