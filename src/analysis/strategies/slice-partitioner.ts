import { debug } from '../../core/index.js';
import type { Task } from '../planning/index.js';

import type { AnalysisOptions } from '../models/index.js';
import type { ExecutionPlanSlice } from './contracts.js';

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

  debug(
    'engine',
    `workerTasks: ${syntaxTasks.length}, typeAwareTasks: ${semanticTasks.length}`
  );

  const slices: ExecutionPlanSlice[] = [];

  if (syntaxTasks.length > 0) {
    slices.push({
      capabilityClass: 'syntax',
      tasks: syntaxTasks,
      rootDir: options.rootDir,
    });
  }

  if (semanticTasks.length > 0) {
    if (options.skipTypeCheck) {
      debug(
        'engine',
        `Skipping ${semanticTasks.length} type-aware tasks (--skip-type-check)`
      );
    } else if (hasProjectContextTask) {
      slices.push({
        capabilityClass: 'project',
        tasks: semanticTasks,
        rootDir: options.rootDir,
        files: options.files,
        buildProjectContext: true,
      });
    } else {
      slices.push({
        capabilityClass: 'type-aware',
        tasks: semanticTasks,
        rootDir: options.rootDir,
        files: options.files,
        buildProjectContext: false,
      });
    }
  }

  return slices;
}
