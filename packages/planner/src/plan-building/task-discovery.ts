/**
 * @fileoverview Level-2 Angular file preclassification and sequential/parallel
 * task discovery for the execution planner (ARC-23).
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultNodeFileSystemPort } from '@ngcompass/cache';
import {
  debug,
  type ConfigOverride,
  type FileSystemPort,
  type ResolvedRule,
} from '@ngcompass/common';
import { ANGULAR_DECORATOR_RE, detectFileType } from '../file-type.js';
import { resolveOverridesForFile } from '../incremental-analysis/overrides.js';
import type { FileType, Task, TaskBuilderContext } from '../models/index.js';
import { getOrDetectFileType } from './plan-converter.js';
import { buildTasksForFileTaskCentric } from './task-builder.js';

const DEFAULT_PARALLEL_THRESHOLD = 10_000;
const DEFAULT_WORKER_COUNT = 4;
const PRECLASSIFY_BATCH_SIZE = 256;

export const buildAllTasks = async (
  files: ReadonlyArray<string>,
  rules: ReadonlyMap<string, ResolvedRule>,
  context?: TaskBuilderContext,
  fileTypeCache?: Map<string, FileType>,
  parallelThreshold = DEFAULT_PARALLEL_THRESHOLD,
  workerCount = DEFAULT_WORKER_COUNT,
  overrides?: ReadonlyArray<ConfigOverride>
): Promise<ReadonlyArray<Task>> => {
  const fs = context?.fs ?? defaultNodeFileSystemPort;
  await preclassifyLogicFiles(files, fileTypeCache, fs);

  if (files.length >= parallelThreshold) {
    const tasks = await tryBuildAllTasksParallel(
      files,
      rules,
      fileTypeCache,
      workerCount,
      overrides,
      fs
    );
    if (tasks) return tasks;
  }

  return buildAllTasksSequential(
    files,
    rules,
    context,
    fileTypeCache,
    overrides
  );
};

const preclassifyLogicFiles = async (
  files: ReadonlyArray<string>,
  fileTypeCache: Map<string, FileType> | undefined,
  fs: FileSystemPort
): Promise<void> => {
  if (!fileTypeCache) return;

  const candidates = files.filter((f) => {
    if (fileTypeCache.has(f)) return false;
    return detectFileType(f) === 'logic';
  });
  if (candidates.length === 0) return;

  debug(
    'planner',
    `Level-2 classification: scanning ${candidates.length} unclassified .ts files for Angular decorators`
  );
  const start = performance.now();

  for (let i = 0; i < candidates.length; i += PRECLASSIFY_BATCH_SIZE) {
    const batch = candidates.slice(i, i + PRECLASSIFY_BATCH_SIZE);
    await Promise.all(
      batch.map(async (filePath) => {
        try {
          const content = await fs.readFile(filePath);
          fileTypeCache.set(
            filePath,
            ANGULAR_DECORATOR_RE.test(content) ? 'angular-class' : 'logic'
          );
        } catch {
          fileTypeCache.set(filePath, 'logic');
        }
      })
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
  files: ReadonlyArray<string>,
  rules: ReadonlyMap<string, ResolvedRule>,
  context?: TaskBuilderContext,
  fileTypeCache?: Map<string, FileType>,
  overrides?: ReadonlyArray<ConfigOverride>
): Promise<Task[]> => {
  const allTasks: Task[] = [];
  for (const file of files) {
    const fileType = getOrDetectFileType(file, fileTypeCache);
    const fileRules = overrides?.length
      ? resolveOverridesForFile(file, rules, overrides)
      : rules;
    const fileTasks = await buildTasksForFileTaskCentric(
      file,
      fileType,
      fileRules,
      context
    );
    allTasks.push(...fileTasks);
  }
  return allTasks;
};

const tryBuildAllTasksParallel = async (
  files: ReadonlyArray<string>,
  rules: ReadonlyMap<string, ResolvedRule>,
  fileTypeCache: Map<string, FileType> | undefined,
  workerCount: number,
  overrides: ReadonlyArray<ConfigOverride> | undefined,
  fs: FileSystemPort
): Promise<Task[] | null> => {
  debug(
    'planner',
    `Parallelizing task discovery across ${workerCount} workers...`
  );

  try {
    const workerPath = await resolveWorkerPath(fs);
    if (!workerPath) {
      debug(
        'planner',
        'Worker script not found, falling back to sequential execution'
      );
      return null;
    }
    debug('planner', `Using worker: ${workerPath}`);

    const chunks = splitIntoChunks(files, workerCount);
    debug(
      'planner',
      `Split ${files.length} files into ${chunks.length} chunks`
    );

    const tasks = await runWorkerChunks(
      chunks,
      workerPath,
      rules,
      fileTypeCache,
      overrides
    );
    debug('planner', `Workers completed. Generated ${tasks.length} tasks.`);
    return tasks;
  } catch (error) {
    debug(
      'planner',
      `Parallel execution failed, falling back to sequential: ${String(error)}`
    );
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

const runWorkerChunks = async (
  chunks: ReadonlyArray<string[]>,
  workerPath: string,
  rules: ReadonlyMap<string, ResolvedRule>,
  fileTypeCache?: Map<string, FileType>,
  overrides?: ReadonlyArray<ConfigOverride>
): Promise<Task[]> => {
  const { Worker } = await import('node:worker_threads');

  const rulesEntries = Array.from(rules.entries());
  const fileTypeCacheEntries = fileTypeCache
    ? Array.from(fileTypeCache.entries())
    : undefined;
  const overridesData = overrides?.length ? [...overrides] : undefined;

  const workerPromises = chunks.map(
    (chunk, index) =>
      new Promise<Task[]>((resolve, reject) => {
        const worker = new Worker(workerPath, {
          workerData: {
            files: chunk,
            rulesEntries,
            fileTypeCacheEntries,
            overridesData,
          },
        });
        worker.on('message', (message: { tasks: Task[] }) =>
          resolve(message.tasks)
        );
        worker.on('error', (err) => {
          debug('planner', `Worker ${index} error: ${String(err)}`);
          reject(err instanceof Error ? err : new Error(String(err)));
        });
        worker.on('exit', (code) => {
          if (code !== 0) {
            reject(new Error(`Worker ${index} stopped with exit code ${code}`));
          }
        });
      })
  );

  const results = await Promise.all(workerPromises);
  return results.flat();
};
