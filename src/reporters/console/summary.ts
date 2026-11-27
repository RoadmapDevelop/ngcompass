import { formatDuration } from '../../core/index.js';
import pc from 'picocolors';
import { getAnalysisStatus } from '../formatting/analysis-status.js';
import { buildLabeledDivider } from '../formatting/blocks.js';
import type { ResultSummary } from '../models/index.js';

export function buildViolationsDivider(): string {
  return buildLabeledDivider('Violations', 'error');
}

export function buildBaselineSuffix(stats?: ResultSummary): string {
  const suppressed = stats?.suppressedByBaseline ?? 0;
  if (suppressed === 0) return '';

  return pc.dim(` · ${suppressed.toLocaleString()} hidden by baseline`);
}

export function buildSummaryLine(
  errorCount: number,
  warningCount: number,
  stats?: ResultSummary
): string {
  const total = errorCount + warningCount;
  const status = stats
    ? getAnalysisStatus(stats)
    : errorCount > 0
      ? { status: 'failed' as const, label: 'FAILED' as const }
      : { status: 'passed-with-warnings' as const, label: 'WARN' as const };

  const failed = status.status === 'failed';
  const statusColor = failed ? pc.red : pc.yellow;
  const statusIcon = failed ? '×' : '!';
  const statusLabel = statusColor(pc.bold(status.label));
  const errorText = pc.red(`${errorCount} error${errorCount !== 1 ? 's' : ''}`);
  const warningText = pc.yellow(
    `${warningCount} warning${warningCount !== 1 ? 's' : ''}`
  );

  return (
    `${statusColor(statusIcon)} ` +
    `${total} violation${total !== 1 ? 's' : ''} ` +
    `(${errorText}, ${warningText})  ` +
    statusLabel +
    buildBaselineSuffix(stats)
  );
}

export function buildProblemNextAction(): string {
  return pc.dim('Run `ngcompass analyze --format html` for a full report.');
}

export function buildAnalysisSummary(stats: ResultSummary): string {
  const files = stats.discoveredFiles ?? stats.scannedFiles ?? stats.totalFiles;

  if (stats.totalTasks === 0 && stats.cachedTasks !== undefined) {
    return (
      `${files.toLocaleString()} files · ` +
      `${pc.dim('fully cached')} · ` +
      `${formatDuration(stats.duration)}`
    );
  }

  const checkLabel = stats.totalTasks === 1 ? 'check' : 'checks';
  const cached =
    stats.cachedTasks && stats.cachedTasks > 0
      ? `, ${stats.cachedTasks.toLocaleString()} cached`
      : '';

  return (
    `${files.toLocaleString()} files · ` +
    `${stats.totalTasks.toLocaleString()} ${checkLabel}${cached} · ` +
    `${formatDuration(stats.duration)}`
  );
}

export function buildPassLine(stats?: ResultSummary): string {
  const status = getAnalysisStatus({ totalErrors: 0, totalWarnings: 0 });
  const label = stats?.suppressedByBaseline
    ? 'No new violations found'
    : 'No violations found';

  return (
    `${pc.green('❯')} ${pc.green(pc.bold(label))} ${pc.dim('·')} ` +
    `${pc.green(pc.bold(status.label))}${buildBaselineSuffix(stats)}`
  );
}

export function formatStepMessage(message: string): string {
  if (message.startsWith('❯ ')) {
    return `${pc.cyan('❯')} ${pc.dim(message.slice(2))}`;
  }

  return pc.dim(message);
}

export function formatInfoMessage(message: string): string {
  if (/^[❯✔✓√]\s/.test(message)) {
    return `${pc.green('❯')} ${pc.dim(message.slice(2))}`;
  }

  return pc.dim(message);
}

export function guidanceForError(message: string): string | null {
  if (/No configuration found/i.test(message)) {
    return 'Run `ngcompass init` to create a starter configuration.';
  }

  if (/Configuration validation failed/i.test(message)) {
    return 'Run `ngcompass config health` for a focused configuration check.';
  }

  if (/File discovery failed/i.test(message)) {
    return 'Check your include/exclude globs and tsconfig parser options.';
  }

  if (/Rule resolution failed/i.test(message)) {
    return 'Check rule names, presets, and plugin configuration.';
  }

  return null;
}
