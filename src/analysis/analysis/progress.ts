import type { RuleResult, WorkerFileProgress } from '../../core/index.js';
import type { AnalysisFileProgress } from '../models/index.js';

export interface BuildFileProgressParams {
  readonly filePath: string;
  readonly taskCount: number;
  readonly results: ReadonlyArray<RuleResult>;
  readonly duration: number;
  readonly typeAware?: boolean;
}

function addFailureCounts(
  result: RuleResult,
  totals: { errorCount: number; warningCount: number }
): void {
  for (const failure of result.failures) {
    if (failure.severity === 'error') totals.errorCount++;
    else if (failure.severity === 'warn') totals.warningCount++;
  }
}

function countSeverityTotals(results: ReadonlyArray<RuleResult>): {
  readonly errorCount: number;
  readonly warningCount: number;
} {
  const totals = { errorCount: 0, warningCount: 0 };
  for (const result of results) addFailureCounts(result, totals);
  return totals;
}

export function buildFileProgress(
  params: BuildFileProgressParams
): AnalysisFileProgress {
  const { errorCount, warningCount } = countSeverityTotals(params.results);
  return {
    filePath: params.filePath,
    taskCount: params.taskCount,
    issueCount: errorCount + warningCount,
    errorCount,
    warningCount,
    duration: params.duration,
    typeAware: params.typeAware,
  };
}

export function isWorkerFileProgress(
  message: unknown
): message is WorkerFileProgress {
  return (
    !!message &&
    typeof message === 'object' &&
    (message as { kind?: unknown }).kind === 'file-progress'
  );
}

export function isAnalysisFileProgress(
  message: unknown
): message is AnalysisFileProgress {
  if (!message || typeof message !== 'object') return false;
  const value = message as Partial<AnalysisFileProgress> & { kind?: unknown };
  return (
    value.kind === 'file-progress' &&
    typeof value.filePath === 'string' &&
    typeof value.taskCount === 'number' &&
    typeof value.issueCount === 'number' &&
    typeof value.errorCount === 'number' &&
    typeof value.warningCount === 'number' &&
    typeof value.duration === 'number'
  );
}
