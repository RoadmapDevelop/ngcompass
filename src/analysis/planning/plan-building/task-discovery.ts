import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createMemoryFileSystemPort,
  debug,
  type ConfigOverride,
  type FileSystemPort,
  type ResolvedRule,
} from '../../../core/index.js';
import { ANGULAR_DECORATOR_RE, detectFileType } from '../file-type.js';
import { resolveOverridesForFile } from '../incremental-analysis/overrides.js';
import type { FileType, Task, TaskBuilderContext } from '../models/index.js';
import { getOrDetectFileType } from './plan-converter.js';
import { buildTasksForFileTaskCentric } from './task-builder.js';

const DEFAULT_PARALLEL_THRESHOLD = 10_000;
const DEFAULT_WORKER_COUNT = 4;
const PRECLASSIFY_BATCH_SIZE = 256;

export interface BuildAllTasksInput {
  readonly files: ReadonlyArray<string>;
  readonly rules: ReadonlyMap<string, ResolvedRule>;
  readonly context?: TaskBuilderContext;
  readonly fileTypeCache?: Map<string, FileType>;
  readonly parallelThreshold?: number;
  readonly workerCount?: number;
  readonly overrides?: ReadonlyArray<ConfigOverride>;
}

export const buildAllTasks = async (
  input: BuildAllTasksInput
): Promise<ReadonlyArray<Task>> => {
  const fs = input.context?.fs ?? createMemoryFileSystemPort();
  const parallelThreshold = input.parallelThreshold ?? DEFAULT_PARALLEL_THRESHOLD;
  const workerCount = input.workerCount ?? DEFAULT_WORKER_COUNT;

  await preclassifyLogicFiles(input.files, input.fileTypeCache, fs);

  if (input.files.length >= parallelThreshold) {
    const tasks = await tryBuildAllTasksParallel(input, workerCount, fs);
    if (tasks) return tasks;
  }

  return buildAllTasksSequential(input);
};

const classifyLogicFile = async (
  filePath: string,
  fileTypeCache: Map<string, FileType>,
  fs: FileSystemPort
): Promise<void> => {
  try {
    const content = await fs.readFile(filePath);
    fileTypeCache.set(
      filePath,
      ANGULAR_DECORATOR_RE.test(content) ? 'angular-class' : 'logic'
    );
  } catch {
    fileTypeCache.set(filePath, 'logic');
  }
};

const preclassifyLogicFiles = async (
  files: ReadonlyArray<string>,
  fileTypeCache: Map<string, FileType> | undefined,
  fs: FileSystemPort
): Promise<void> => {
  if (!fileTypeCache) return;

  const candidates = files.filter(
    (f) => !fileTypeCache.has(f) && detectFileType(f) === 'logic'
  );
  if (candidates.length === 0) return;

  debug(
    'planner',
    `Level-2 classification: scanning ${candidates.length} unclassified .ts files for Angular decorators`
  );
  const start = performance.now();

  for (let i = 0; i < candidates.length; i += PRECLASSIFY_BATCH_SIZE) {
    const batch = candidates.slice(i, i + PRECLASSIFY_BATCH_SIZE);
    await Promise.all(
      batch.map((filePath) => classifyLogicFile(filePath, fileTypeCache, fs))
    );
  }

  const upgraded = [...fileTypeCache.values()].filter(
    (v) => v === 'angular-class'
  ).length;
  debug(
    'planner',
    `Level-2 classification complete in ${(performance.now() - start).toFixed(1)}ms — upgraded ${upgraded} files to 'angular-class'`
  );
};

const buildAllTasksSequential = async (
  input: BuildAllTasksInput
): Promise<Task[]> => {
  const allTasks: Task[] = [];
  for (const file of input.files) {
    const fileType = getOrDetectFileType(file, input.fileTypeCache);
    const fileRules = input.overrides?.length
      ? resolveOverridesForFile(file, input.rules, input.overrides)
      : input.rules;
    const fileTasks = await buildTasksForFileTaskCentric({
      filePath: file,
      fileType,
      rules: fileRules,
      context: input.context,
    });
    allTasks.push(...fileTasks);
  }
  return allTasks;
};

const tryBuildAllTasksParallel = async (
  input: BuildAllTasksInput,
  workerCount: number,
  fs: FileSystemPort
): Promise<Task[] | null> => {
  debug(
    'planner',
    `Parallelizing task discovery across ${workerCount} workers...`
  );
  try {
    const workerPath = await resolveWorkerPath(fs);
    if (!workerPath) {
      debug('planner', 'Worker script not found, falling back to sequential execution');
      return null;
    }
    debug('planner', `Using worker: ${workerPath}`);

    const chunks = splitIntoChunks(input.files, workerCount);
    debug('planner', `Split ${input.files.length} files into ${chunks.length} chunks`);

    const tasks = await runWorkerChunks(chunks, workerPath, input);
    debug('planner', `Workers completed. Generated ${tasks.length} tasks.`);
    return tasks;
  } catch (error) {
    debug('planner', `Parallel execution failed, falling back to sequential: ${String(error)}`);
    return null;
  }
};

const resolveWorkerPath = async (
  fs: FileSystemPort
): Promise<string | null> => {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, 'worker.js'),
    join(here, 'worker.cjs'),
    join(here, 'planner', 'worker.js'),
    join(here, 'planner', 'worker.cjs'),
  ];
  for (const candidate of candidates) {
    if (await fs.exists(candidate)) return candidate;
  }
  return null;
};

const splitIntoChunks = (
  items: ReadonlyArray<string>,
  chunkCount: number
): string[][] => {
  const size = Math.max(1, Math.ceil(items.length / chunkCount));
  const chunks: string[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
};

const spawnPlanWorker = async (
  workerPath: string,
  workerData: Record<string, unknown>,
  index: number
): Promise<Task[]> => {
  const { Worker } = await import('node:worker_threads');
  return new Promise<Task[]>((resolve, reject) => {
    const worker = new Worker(workerPath, { workerData });
    worker.on('message', (message: { tasks: Task[] }) => resolve(message.tasks));
    worker.on('error', (err) => {
      debug('planner', `Worker ${index} error: ${String(err)}`);
      reject(err instanceof Error ? err : new Error(String(err)));
    });
    worker.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Worker ${index} stopped with exit code ${code}`));
      }
    });
  });
};

const runWorkerChunks = async (
  chunks: ReadonlyArray<string[]>,
  workerPath: string,
  input: BuildAllTasksInput
): Promise<Task[]> => {
  const rulesEntries = Array.from(input.rules.entries());
  const fileTypeCacheEntries = input.fileTypeCache
    ? Array.from(input.fileTypeCache.entries())
    : undefined;
  const overridesData = input.overrides?.length ? [...input.overrides] : undefined;

  const results = await Promise.all(
    chunks.map((chunk, index) =>
      spawnPlanWorker(
        workerPath,
        { files: chunk, rulesEntries, fileTypeCacheEntries, overridesData },
        index
      )
    )
  );
  return results.flat();
};
