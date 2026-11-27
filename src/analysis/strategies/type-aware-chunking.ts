import { groupTasksByFile, type Task } from '../planning/index.js';

function isTsProgramRoot(filePath: string): boolean {
  return (
    (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) &&
    !filePath.endsWith('.d.ts')
  );
}

const DEFAULT_TYPE_AWARE_FILE_CONCURRENCY = 1;
const ABSOLUTE_MAX_TYPE_AWARE_FILE_CONCURRENCY = 8;

export interface TypeAwareChunkWork {
  readonly index: number;
  readonly tasks: ReadonlyArray<Task>;
  readonly files: ReadonlyArray<string>;
  readonly programRootFiles: ReadonlyArray<string>;
  readonly buildProjectContext: boolean;
}

export function getTypeAwareFileConcurrency(
  requested: number | undefined,
  maxWorkers: number
): number {
  const parsed =
    requested == null || Number.isNaN(requested)
      ? DEFAULT_TYPE_AWARE_FILE_CONCURRENCY
      : Math.floor(requested);
  return Math.max(
    1,
    Math.min(parsed, maxWorkers, ABSOLUTE_MAX_TYPE_AWARE_FILE_CONCURRENCY)
  );
}

export function getTypeScriptRootFiles(tasks: ReadonlyArray<Task>): string[] {
  const roots = new Set<string>();
  for (const task of tasks) {
    const tsPath = task.inputs.typescript.path;
    if (isTsProgramRoot(tsPath)) roots.add(tsPath);
  }
  return [...roots];
}

export function resolveTypeAwareContextFiles(
  projectFiles: ReadonlyArray<string> | undefined,
  chunk: TypeAwareChunkWork
): ReadonlyArray<string> {
  return chunk.buildProjectContext && projectFiles ? projectFiles : chunk.files;
}

export function buildSubChunk(
  index: number,
  fileEntries: ReadonlyArray<[string, Task[]]>,
  buildProjectContext: boolean
): TypeAwareChunkWork {
  const subTasks = fileEntries.flatMap(([, t]) => t);
  return {
    index,
    tasks: subTasks,
    files: fileEntries.map(([f]) => f),
    programRootFiles: getTypeScriptRootFiles(subTasks),
    buildProjectContext,
  };
}

export function filterChunkToRemainingFiles(
  chunk: TypeAwareChunkWork,
  completedFiles: ReadonlySet<string>
): TypeAwareChunkWork | null {
  if (completedFiles.size === 0) return chunk;
  const remainingEntries = Array.from(
    groupTasksByFile(chunk.tasks).entries()
  ).filter(([filePath]) => !completedFiles.has(filePath));
  if (remainingEntries.length === 0) return null;
  return buildSubChunk(chunk.index, remainingEntries, chunk.buildProjectContext);
}
