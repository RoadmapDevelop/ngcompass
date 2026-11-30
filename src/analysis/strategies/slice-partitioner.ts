import { debug } from '../../core/index.js';
import type { Task } from '../planning/index.js';

import type { AnalysisOptions } from '../models/index.js';
import type { ExecutionPlanSlice } from './contracts.js';

function classifyTasks(tasks: ReadonlyArray<Task>): {
  readonly syntaxTasks: Task[];
  readonly semanticTasks: Task[];
  readonly hasProjectContextTask: boolean;
} {
  const syntaxTasks: Task[] = [];
  const semanticTasks: Task[] = [];
  let hasProjectContextTask = false;

  for (const task of tasks) {
    if (task.needsProjectContext) {
      hasProjectContextTask = true;
      semanticTasks.push(task);
    } else if (task.needsTypeChecker) {
      semanticTasks.push(task);
    } else {
      syntaxTasks.push(task);
    }
  }
  return { syntaxTasks, semanticTasks, hasProjectContextTask };
}

function buildSemanticSlice(
  semanticTasks: readonly Task[],
  hasProjectContextTask: boolean,
  options: AnalysisOptions
): ExecutionPlanSlice | undefined {
  if (semanticTasks.length === 0) return undefined;
  if (options.skipTypeCheck) {
    debug('engine', `Skipping ${semanticTasks.length} type-aware tasks (--skip-type-check)`);
    return undefined;
  }
  return {
    capabilityClass: hasProjectContextTask ? 'project' : 'type-aware',
    tasks: semanticTasks,
    rootDir: options.rootDir,
    files: options.files,
    buildProjectContext: hasProjectContextTask,
  };
}

/**
 * Partitions planned tasks into capability-tagged execution slices so the
 * strategy registry routes syntax, type-aware, and project-scoped work cleanly
 * while sharing one TypeScript Program whenever project-context and type-aware
 * rules run together.
 */
export function partitionTasksIntoSlices(
  tasks: ReadonlyArray<Task>,
  options: AnalysisOptions
): ReadonlyArray<ExecutionPlanSlice> {
  const { syntaxTasks, semanticTasks, hasProjectContextTask } = classifyTasks(tasks);
  debug('engine', `workerTasks: ${syntaxTasks.length}, typeAwareTasks: ${semanticTasks.length}`);

  const slices: ExecutionPlanSlice[] = [];
  if (syntaxTasks.length > 0) {
    slices.push({ capabilityClass: 'syntax', tasks: syntaxTasks, rootDir: options.rootDir });
  }
  const semanticSlice = buildSemanticSlice(semanticTasks, hasProjectContextTask, options);
  if (semanticSlice) slices.push(semanticSlice);
  return slices;
}
