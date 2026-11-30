/**
 * @fileoverview Worker file-progress event builder shared by CLI worker entrypoints.
 */
import type { RuleResult, WorkerFileProgress } from '../../core/index.js';

export interface BuildWorkerProgressParams {
  readonly filePath: string;
  readonly taskCount: number;
  readonly results: ReadonlyArray<RuleResult>;
  readonly duration: number;
  readonly typeAware: boolean;
}

interface SeverityCounts {
  readonly errorCount: number;
  readonly warningCount: number;
}

function countFailureSeverities(
  failures: RuleResult['failures']
): SeverityCounts {
  let errorCount = 0;
  let warningCount = 0;
  for (const failure of failures) {
    if (failure.severity === 'error') errorCount++;
    else if (failure.severity === 'warn') warningCount++;
  }
  return { errorCount, warningCount };
}

function countResultSeverities(
  results: ReadonlyArray<RuleResult>
): SeverityCounts {
  let errorCount = 0;
  let warningCount = 0;
  for (const result of results) {
    const counts = countFailureSeverities(result.failures);
    errorCount += counts.errorCount;
    warningCount += counts.warningCount;
  }
  return { errorCount, warningCount };
}

export function buildWorkerProgress(
  params: BuildWorkerProgressParams
): WorkerFileProgress {
  const { errorCount, warningCount } = countResultSeverities(params.results);
  return {
    kind: 'file-progress',
    filePath: params.filePath,
    taskCount: params.taskCount,
    issueCount: errorCount + warningCount,
    errorCount,
    warningCount,
    duration: params.duration,
    typeAware: params.typeAware,
  };
}
