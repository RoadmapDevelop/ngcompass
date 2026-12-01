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

const EXACT_RULE_CATEGORIES: Readonly<Record<string, string>> = {
  'no-bypass-sanitization': 'Security',
  'template-no-unsafe-bindings': 'Security',
  'template-prefer-control-flow': 'Template',
  'template-no-async-pipe-duplication': 'Template',
  'prefer-on-push-component-change-detection': 'Performance',
  'prefer-inject-over-constructor-di': 'Modern API',
  'no-document-access': 'SSR',
  'prefer-after-render-over-after-view-init': 'SSR',
};

const PREFIX_RULE_CATEGORIES: ReadonlyArray<readonly [string, string]> = [
  ['template-no-', 'Performance'],
  ['template-track', 'Performance'],
  ['rxjs-', 'Reactivity'],
  ['toSignal-', 'Reactivity'],
  ['signal-avoid', 'Reactivity'],
  ['signal-prefer-computed', 'Reactivity'],
  ['signal-prefer-', 'Modern API'],
  ['spec-', 'Testing'],
];

export function categoryForRule(ruleName: string): string {
  const exact = EXACT_RULE_CATEGORIES[ruleName];
  if (exact) return exact;
  const prefixMatch = PREFIX_RULE_CATEGORIES.find(([prefix]) =>
    ruleName.startsWith(prefix)
  );
  return prefixMatch ? prefixMatch[1] : 'Correctness';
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

function groupFailuresByPath(
  results: ReadonlyArray<RuleResult>
): Map<string, RuleFailure[]> {
  const grouped = new Map<string, RuleFailure[]>();
  for (const failure of collectFailures(results)) {
    const list = grouped.get(failure.filePath);
    if (list) {
      list.push(failure);
    } else {
      grouped.set(failure.filePath, [failure]);
    }
  }
  return grouped;
}

function compareFailures(a: RuleFailure, b: RuleFailure): number {
  const severityDiff = severityRank(a.severity) - severityRank(b.severity);
  if (severityDiff !== 0) return severityDiff;
  const ruleDiff = a.ruleName.localeCompare(b.ruleName);
  if (ruleDiff !== 0) return ruleDiff;
  return compareByPosition(a, b);
}

function toFileBucket(
  filePath: string,
  failures: readonly RuleFailure[]
): FileBucket {
  const sortedFailures = [...failures].sort(compareFailures);
  const errorCount = sortedFailures.filter((failure) =>
    isErrorSeverity(failure.severity)
  ).length;

  return {
    filePath,
    relativePath: relativeToRoot(filePath),
    failures: sortedFailures,
    errorCount,
    warningCount: sortedFailures.length - errorCount,
    dominantSeverity: sortedFailures[0]?.severity ?? 'info',
  };
}

function compareFileBuckets(a: FileBucket, b: FileBucket): number {
  if (b.errorCount !== a.errorCount) return b.errorCount - a.errorCount;
  if (b.failures.length !== a.failures.length) {
    return b.failures.length - a.failures.length;
  }
  return a.relativePath.localeCompare(b.relativePath);
}

export function bucketFiles(
  results: ReadonlyArray<RuleResult>
): FileBucket[] {
  const grouped = groupFailuresByPath(results);
  return [...grouped.entries()]
    .map(([filePath, failures]) => toFileBucket(filePath, failures))
    .sort(compareFileBuckets);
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
