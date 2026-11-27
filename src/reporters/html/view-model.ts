import path from 'node:path';
import process from 'node:process';
import type { RuleFailure, RuleResult } from '../../core/index.js';
import {
  compareByPosition,
  isErrorSeverity,
  severityRank,
} from '../formatting/severity-utils.js';

export const SEVERITY_ORDER = [
  'critical',
  'high',
  'error',
  'moderate',
  'warn',
  'low',
  'info',
  'hint',
] as const;

export type SeverityCount = Partial<Record<string, number>>;
export type CategoryCount = Record<string, number>;

export interface FileBucket {
  readonly filePath: string;
  readonly relativePath: string;
  readonly failures: readonly RuleFailure[];
  readonly errorCount: number;
  readonly warningCount: number;
  readonly dominantSeverity: string;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function relativeToRoot(filePath: string): string {
  return path.relative(process.cwd(), filePath).replace(/\\/g, '/');
}

export function formatTimestamp(date: Date): string {
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function severityColorClass(severity: string): string {
  switch (severity) {
    case 'critical':
      return 'sev-critical';
    case 'high':
      return 'sev-high';
    case 'error':
      return 'sev-error';
    case 'moderate':
      return 'sev-moderate';
    case 'warn':
    case 'warning':
      return 'sev-warning';
    case 'low':
      return 'sev-low';
    case 'info':
      return 'sev-info';
    case 'hint':
      return 'sev-hint';
    default:
      return 'sev-info';
  }
}

export function humanSeverity(severity: string): string {
  if (severity === 'warn') return 'Warning';
  return severity.charAt(0).toUpperCase() + severity.slice(1);
}

export function categoryForRule(ruleName: string): string {
  if (
    ruleName === 'no-bypass-sanitization' ||
    ruleName === 'template-no-unsafe-bindings'
  ) {
    return 'Security';
  }
  if (
    ruleName === 'template-prefer-control-flow' ||
    ruleName === 'template-no-async-pipe-duplication'
  ) {
    return 'Template';
  }
  if (
    ruleName.startsWith('template-no-') ||
    ruleName.startsWith('template-track') ||
    ruleName === 'prefer-on-push-component-change-detection'
  ) {
    return 'Performance';
  }
  if (
    ruleName.startsWith('rxjs-') ||
    ruleName.startsWith('toSignal-') ||
    ruleName.startsWith('signal-avoid') ||
    ruleName.startsWith('signal-prefer-computed')
  ) {
    return 'Reactivity';
  }
  if (
    ruleName.startsWith('signal-prefer-') ||
    ruleName === 'prefer-inject-over-constructor-di'
  ) {
    return 'Modern API';
  }
  if (
    ruleName === 'no-document-access' ||
    ruleName === 'prefer-after-render-over-after-view-init'
  ) {
    return 'SSR';
  }
  if (ruleName.startsWith('spec-')) {
    return 'Testing';
  }
  return 'Correctness';
}

export function categoryColorClass(category: string): string {
  switch (category) {
    case 'Performance':
      return 'cat-performance';
    case 'Reactivity':
      return 'cat-reactivity';
    case 'Modern API':
      return 'cat-modern-api';
    case 'Security':
      return 'cat-security';
    case 'SSR':
      return 'cat-ssr';
    case 'Template':
      return 'cat-template';
    case 'Testing':
      return 'cat-testing';
    default:
      return 'cat-correctness';
  }
}

export function collectFailures(
  results: ReadonlyArray<RuleResult>
): RuleFailure[] {
  return results.flatMap((result) => result.failures);
}

export function bucketFiles(
  results: ReadonlyArray<RuleResult>
): FileBucket[] {
  const grouped = new Map<string, RuleFailure[]>();

  for (const result of results) {
    for (const failure of result.failures) {
      const list = grouped.get(failure.filePath);
      if (list) {
        list.push(failure);
      } else {
        grouped.set(failure.filePath, [failure]);
      }
    }
  }

  return [...grouped.entries()]
    .map(([filePath, failures]) => {
      const sortedFailures = [...failures].sort((a, b) => {
        const severityDiff = severityRank(a.severity) - severityRank(b.severity);
        if (severityDiff !== 0) return severityDiff;
        const ruleDiff = a.ruleName.localeCompare(b.ruleName);
        if (ruleDiff !== 0) return ruleDiff;
        return compareByPosition(a, b);
      });

      const errorCount = sortedFailures.filter((failure) =>
        isErrorSeverity(failure.severity)
      ).length;
      const warningCount = sortedFailures.length - errorCount;
      const dominantSeverity = sortedFailures[0]?.severity ?? 'info';

      return {
        filePath,
        relativePath: relativeToRoot(filePath),
        failures: sortedFailures,
        errorCount,
        warningCount,
        dominantSeverity,
      } satisfies FileBucket;
    })
    .sort((a, b) => {
      if (b.errorCount !== a.errorCount) return b.errorCount - a.errorCount;
      if (b.failures.length !== a.failures.length) {
        return b.failures.length - a.failures.length;
      }
      return a.relativePath.localeCompare(b.relativePath);
    });
}

export function summarizeSeverities(
  failures: ReadonlyArray<RuleFailure>
): SeverityCount {
  const counts: SeverityCount = {};
  for (const failure of failures) {
    counts[failure.severity] = (counts[failure.severity] ?? 0) + 1;
  }
  return counts;
}

export function summarizeRules(
  failures: ReadonlyArray<RuleFailure>
): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const failure of failures) {
    counts.set(failure.ruleName, (counts.get(failure.ruleName) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
}

export function summarizeCategories(
  failures: ReadonlyArray<RuleFailure>
): Array<[string, number]> {
  const counts: CategoryCount = {};
  for (const failure of failures) {
    const category = categoryForRule(failure.ruleName);
    counts[category] = (counts[category] ?? 0) + 1;
  }
  return Object.entries(counts).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  );
}

export function uniqueRules(failures: ReadonlyArray<RuleFailure>): string[] {
  return [...new Set(failures.map((failure) => failure.ruleName))].sort();
}

export function buildSelectOptions(values: ReadonlyArray<string>): string {
  return values
    .map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`)
    .join('');
}
