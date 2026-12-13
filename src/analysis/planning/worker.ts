import { initDefaultHasher as initHasher } from './task-identity/default-hasher.js';
import { parentPort, workerData } from 'node:worker_threads';
import type { ConfigOverride, ResolvedRule } from '../../core/index.js';
import { detectFileType } from './file-type.js';
import { resolveOverridesForFile } from './incremental-analysis/overrides.js';
import { buildTasksForFileTaskCentric } from './plan-building/task-builder.js';
import type {
  FileType,
  Task,
  TaskBuilderContext,
  TaskInputs,
  WorkerData,
  WorkerResult,
} from './models/index.js';

const main = async (): Promise<void> => {
  const port = parentPort;
  if (!port) return;

  try {
    const { files, rulesEntries, fileTypeCacheEntries, overridesData } =
      workerData as WorkerData;

    const rules = new Map<string, ResolvedRule>(rulesEntries);
    const fileTypeCache = fileTypeCacheEntries
      ? new Map<string, FileType>(fileTypeCacheEntries)
      : undefined;

    if (rules.size !== rulesEntries.length) {
      throw new Error(
        `Map serialization round-trip failed: expected ${rulesEntries.length} rules, ` +
          `got ${rules.size}. Worker data may have been corrupted by structured-clone.`
      );
    }

    await initHasher();

    const context: TaskBuilderContext = {
      hashCache: new Map<string, string>(),
      resourceCache: new Map<string, TaskInputs>(),
    };

    const tasks = await buildTasksForFiles({
      files,
      rules,
      fileTypeCache,
      context,
      overrides: overridesData,
    });
    port.postMessage({ tasks } satisfies WorkerResult);
  } catch (error) {
    port.postMessage({ tasks: [] } satisfies WorkerResult);
    throw error;
  }
};

interface BuildTasksForFilesInput {
  readonly files: ReadonlyArray<string>;
  readonly rules: ReadonlyMap<string, ResolvedRule>;
  readonly fileTypeCache?: Map<string, FileType>;
  readonly context: TaskBuilderContext;
  readonly overrides?: ConfigOverride[];
}

const buildTasksForFiles = async (
  input: BuildTasksForFilesInput
): Promise<Task[]> => {
  const tasks: Task[] = [];
  for (const file of input.files) {
    const fileType = input.fileTypeCache?.get(file) ?? detectFileType(file);
    const fileRules = input.overrides?.length
      ? resolveOverridesForFile(file, input.rules, input.overrides)
      : input.rules;
    const fileTasks = await buildTasksForFileTaskCentric({
      filePath: file,
      fileType,
      rules: fileRules,
      context: input.context,
    });
    tasks.push(...fileTasks);
  }
  return tasks;
};

void main();
