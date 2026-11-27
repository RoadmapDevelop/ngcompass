import path from 'node:path';
import type { RuleFailure } from '../../core/index.js';
import {
  compareByPosition,
  isErrorSeverity,
} from '../formatting/severity-utils.js';

export interface SeverityCounts {
  readonly errorCount: number;
  readonly warningCount: number;
}

export function countSeverities(
  failures: readonly RuleFailure[]
): SeverityCounts {
  let errorCount = 0;
  let warningCount = 0;
  for (const failure of failures) {
    if (isErrorSeverity(failure.severity)) {
      errorCount++;
    } else {
      warningCount++;
    }
  }
  return { errorCount, warningCount };
}

export function groupFailuresByFile(
  failures: readonly RuleFailure[],
  cwd: string
): Map<string, RuleFailure[]> {
  const map = new Map<string, RuleFailure[]>();
  for (const failure of failures) {
    const relativePath = path.relative(cwd, failure.filePath);
    const existing = map.get(relativePath);
    if (existing) {
      existing.push(failure);
    } else {
      map.set(relativePath, [failure]);
    }
  }
  return map;
}

export function sortedByPosition(failures: readonly RuleFailure[]): RuleFailure[] {
  return [...failures].sort(compareByPosition);
}

export function computeLocationWidth(failures: readonly RuleFailure[]): number {
  return failures.reduce(
    (max, failure) => Math.max(max, `${failure.line}:${failure.column}`.length),
    0
  );
}
