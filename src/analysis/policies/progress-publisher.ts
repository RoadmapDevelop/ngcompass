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

/**
 * Structured, I/O-free progress publisher for the analysis kernel.
 * Keeps stderr spinners/progress bars strictly in the CLI adapter while preserving
 * full backward compatibility with legacy AnalysisOptions callbacks.
 */
export function createProgressPublisher(
  options: ProgressPublisherOptions
): ProgressPublisher {
  const totalTasks = Math.max(0, options.totalTasks);
  let completedTasks = Math.min(
    Math.max(0, options.initialCompleted ?? 0),
    totalTasks
  );
  const listeners = new Set<ProgressEventListener>();
  if (options.onEvent) listeners.add(options.onEvent);

  const dispatch = (event: AnalysisProgressEvent): void => {
    for (const listener of listeners) {
      listener(event);
    }
  };

  if (completedTasks > 0) {
    options.onProgress?.(completedTasks, totalTasks);
    dispatch({
      kind: 'task-progress',
      completed: completedTasks,
      total: totalTasks,
    });
  }

  return {
    get totalTasks(): number {
      return totalTasks;
    },
    get completedTasks(): number {
      return completedTasks;
    },
    advance(delta: number): void {
      if (delta <= 0) return;
      completedTasks = Math.min(completedTasks + delta, totalTasks);
      options.onProgress?.(completedTasks, totalTasks);
      dispatch({
        kind: 'task-progress',
        completed: completedTasks,
        total: totalTasks,
      });
    },
    emitFileProgress(event: AnalysisFileProgress): void {
      options.onFileProgress?.(event);
      dispatch({ kind: 'file-progress', event });
    },
    emitNotice(message: string): void {
      options.onNotice?.(message);
      dispatch({ kind: 'notice', message });
    },
    emitFileSkipped(filePath: string): void {
      options.onFileSkipped?.(filePath);
      dispatch({ kind: 'file-skipped', filePath });
    },
    startStage(stage: string): void {
      dispatch({ kind: 'stage-start', stage });
    },
    completeStage(stage: string, durationMs: number): void {
      dispatch({ kind: 'stage-complete', stage, durationMs });
    },
    subscribe(listener: ProgressEventListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
