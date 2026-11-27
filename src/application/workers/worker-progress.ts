/**
 * @fileoverview Worker file-progress event builder shared by CLI worker entrypoints.
 */
import type { RuleResult, WorkerFileProgress } from '../../core/index.js';

export function buildWorkerProgress(
  filePath: string,
  taskCount: number,
  results: ReadonlyArray<RuleResult>,
  duration: number,
  typeAware: boolean
): WorkerFileProgress {
  let errorCount = 0;
  let warningCount = 0;
  for (const result of results) {
    for (const failure of result.failures) {
      if (failure.severity === 'error') errorCount++;
      else if (failure.severity === 'warn') warningCount++;
    }
  }
  return {
    kind: 'file-progress',
    filePath,
    taskCount,
    issueCount: errorCount + warningCount,
    errorCount,
    warningCount,
    duration,
    typeAware,
  };
}
