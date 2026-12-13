import process from 'node:process';
import type { RuleResult } from '../core/index.js';
import pc from 'picocolors';
import { getAnalysisStatus } from './formatting/analysis-status.js';
import { TextBaselineReporter } from './reporters/baseline.js';
import { TextCacheReporter } from './reporters/cache.js';
import { TextConfigReporter } from './reporters/config.js';
import { ConsoleReporter } from './console/index.js';
import { HtmlReporter } from './html/index.js';
import { JsonReporter } from './reporters/json-reporter.js';
import { RulesReporter } from './reporters/rules-reporter.js';
import type {
  RulesReporterOptions,
  BaselineReporter,
  CacheReporter,
  ConfigReporter,
  ConsoleReporterOptions,
  ParseError,
  Reporter,
  ReporterFormat,
  ResultSummary,
} from './models/index.js';
import { SarifReporter } from './reporters/sarif-reporter.js';

class CompoundReporter implements Reporter {
  private readonly progress: ConsoleReporter;
  private pendingResults?: ReadonlyArray<RuleResult>;

  constructor(
    private readonly inner: Reporter,
    options?: ConsoleReporterOptions
  ) {
    const stderrOutput = {
      write: (line: string) => process.stderr.write(line + '\n'),
      error: (line: string) => process.stderr.write(line + '\n'),
    };
    this.progress = new ConsoleReporter(stderrOutput, {
      ...options,
      compact: false,
      phaseStream: process.stderr,
    });
  }

  report(results: ReadonlyArray<RuleResult>): void {
    this.inner.report(results);
    this.pendingResults = results;
  }

  parseErrors(errors: ReadonlyArray<ParseError>): void {
    if (errors.length > 0) this.progress.parseErrors(errors);
    this.inner.parseErrors(errors);
  }

  error(error: Error): void {
    this.progress.error(error);
  }

  summary(stats: ResultSummary): void {
    this.progress.summary(stats);
    this.inner.summary(stats);

    if (!this.pendingResults) return;

    const fileCountsLine = formatFileCountsLine(stats, this.pendingResults);
    if (fileCountsLine) process.stderr.write(fileCountsLine);
    process.stderr.write(formatViolationSummaryLine(stats));
    this.pendingResults = undefined;
  }

  step(message: string): void {
    this.progress.step(message);
  }
  info(message: string): void {
    this.progress.info(message);
  }
  debug(message: string): void {
    this.progress.debug(message);
  }
  clearLine(): void {
    this.progress.clearLine();
  }
}

function formatFileCountsLine(
  stats: ResultSummary,
  results: ReadonlyArray<RuleResult>
): string | undefined {
  const scannedFiles = stats.discoveredFiles ?? stats.scannedFiles ?? 0;
  if (scannedFiles <= 0) return undefined;

  const filesWithViolations = new Set(
    results.flatMap((r) => r.failures.map((f) => f.filePath))
  ).size;
  const cleanFiles = scannedFiles - filesWithViolations;
  const violationPart =
    filesWithViolations > 0
      ? `  ${pc.red('✗')} ${pc.red(`${filesWithViolations.toLocaleString()} files with violations`)}`
      : '';
  return `${pc.green('❯')} ${pc.bold(cleanFiles.toLocaleString() + ' files')}  ${pc.dim('no issues')}${violationPart}\n`;
}

function formatViolationSummaryLine(stats: ResultSummary): string {
  const { totalErrors, totalWarnings } = stats;
  const total = totalErrors + totalWarnings;
  if (total <= 0) {
    return `${pc.green('❯')} ${pc.green('No violations found')}\n`;
  }

  const { status, label } = getAnalysisStatus(stats);
  const failed = status === 'failed';
  const errorText = pc.red(
    `${totalErrors} error${totalErrors !== 1 ? 's' : ''}`
  );
  const warningText = pc.yellow(
    `${totalWarnings} warning${totalWarnings !== 1 ? 's' : ''}`
  );
  const icon = failed ? pc.red('×') : pc.yellow('!');
  const statusLabel = failed
    ? pc.bold(pc.red(label))
    : pc.bold(pc.yellow(label));
  return `${icon} ${total} violation${total !== 1 ? 's' : ''} (${errorText}, ${warningText})  ${statusLabel}\n`;
}

export function getReporter(
  format: ReporterFormat = 'console',
  options?: ConsoleReporterOptions
): Reporter {
  switch (format) {
    case 'json':
      return new CompoundReporter(new JsonReporter(), options);
    case 'sarif':
      return new CompoundReporter(new SarifReporter(), options);
    case 'console':
      return new ConsoleReporter(undefined, options);
    case 'html':
    case 'ui':
      return new CompoundReporter(
        new HtmlReporter(options?.outputPath, undefined, {
          autoOpen: true,
          sourceReader: options?.sourceReader,
          fileSystem: options?.fileSystem,
        }),
        options
      );
    default: {
      const exhaustive: never = format;
      throw new Error(`Unknown reporter format: "${String(exhaustive)}"`);
    }
  }
}

export function getConfigReporter(): ConfigReporter {
  return new TextConfigReporter();
}

export function getCacheReporter(): CacheReporter {
  return new TextCacheReporter();
}

export function getBaselineReporter(): BaselineReporter {
  return new TextBaselineReporter();
}

export function getRulesReporter(
  options?: RulesReporterOptions
): RulesReporter {
  return new RulesReporter(options);
}
