import type { WorkerMessageResult } from '../../core/index.js';
import { groupTasksByFile, type Task } from '../planning/index.js';

import type { AnalysisFileProgress } from '../models/index.js';

export interface WorkerLike {
  on(event: 'message', listener: (msg: WorkerMessageResult) => void): this;
  on(event: 'error', listener: (err: Error) => void): this;
  on(event: 'exit', listener: (code: number) => void): this;
  removeAllListeners(): this;
  terminate(): Promise<number>;
}

export interface WorkerChunkData {
  readonly rootDir: string;
  readonly tasks: Task[];
}

export type WorkerFactory = (
  workerPath: string,
  workerData: WorkerChunkData
) => WorkerLike;

export interface WorkerPoolOptions {
  readonly workerPath: string;
  readonly maxWorkers?: number;
  readonly timeoutMs?: number;
  readonly workerFactory?: WorkerFactory;
}

export interface WorkerPoolRunOptions {
  readonly rootDir: string;
  readonly tasks: ReadonlyArray<Task>;
  readonly signal?: AbortSignal;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
}

/**
 * Distributes file-grouped tasks across worker buckets using longest-processing-time
 * greedy balancing so every file stays on one worker and bucket order is deterministic.
 */
export function distributeTasks(
  tasks: ReadonlyArray<Task>,
  workerCount: number
): Task[][] {
  const count = Math.max(1, workerCount);
  const tasksByFile = groupTasksByFile(tasks);
  const sortedFiles = Array.from(tasksByFile.values()).sort(
    (a, b) => b.length - a.length
  );

  const buckets: Task[][] = Array.from({ length: count }, () => []);
  const bucketLoads = new Array<number>(count).fill(0);

  for (const fileTasks of sortedFiles) {
    let minLoadIndex = 0;
    let minLoad = bucketLoads[0];
    for (let i = 1; i < count; i++) {
      if (bucketLoads[i] < minLoad) {
        minLoad = bucketLoads[i];
        minLoadIndex = i;
      }
    }
    buckets[minLoadIndex].push(...fileTasks);
    bucketLoads[minLoadIndex] += fileTasks.length;
  }
  return buckets;
}
