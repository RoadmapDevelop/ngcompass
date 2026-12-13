import process from 'node:process';
import type { RuleFailure, RuleResult } from '../../core/index.js';
import pc from 'picocolors';
import {
  createFileSystemSourceReader,
  defaultSourceReader,
} from '../formatting/code-frame.js';
import { processOutput } from '../formatting/output.js';
import type {
  ConsoleReporterOptions,
  ParseError,
  Reporter,
  ReporterOutput,
  ResultSummary,
  SourceReader,
} from '../models/index.js';
import {
  renderCompactBlocks,
  renderRichBlocks,
} from './diagnostic-formatter.js';
import { countSeverities, groupFailuresByFile } from './grouping.js';
import {
  buildAnalysisSummary,
  buildPassLine,
  buildProblemNextAction,
  buildSummaryLine,
  buildViolationsDivider,
  formatInfoMessage,
  formatStepMessage,
  guidanceForError,
} from './summary.js';

function formatSkippedPart(skippedFiles: number): string {
  if (skippedFiles <= 0) return '';
  return `  ${pc.yellow('⊘')} ${pc.yellow(`${skippedFiles.toLocaleString()} files skipped`)}`;
}

export class ConsoleReporter implements Reporter {
  private readonly compact: boolean;
  private readonly quiet: boolean;
  private readonly noRecommendation: boolean;
  private readonly sourceReader: SourceReader;
  private readonly cwd: string;
  private lastSummary?: ResultSummary;

  constructor(
    private readonly out: ReporterOutput = processOutput,
    options?: ConsoleReporterOptions,
    sourceReader?: SourceReader
  ) {
    this.compact = options?.compact ?? false;
    this.quiet = options?.quiet ?? false;
    this.noRecommendation = options?.noRecommendation ?? false;
    this.sourceReader =
      sourceReader ??
      options?.sourceReader ??
      (options?.fileSystem
        ? createFileSystemSourceReader(options.fileSystem)
        : defaultSourceReader);
    this.cwd = options?.cwd ?? process.cwd();
  }

  report(results: ReadonlyArray<RuleResult>): void {
    const allFailures = this.extractAllFailures(results);
    const scannedFiles =
      this.lastSummary?.discoveredFiles ?? this.lastSummary?.scannedFiles ?? 0;
    const skippedFiles = this.lastSummary?.skippedFiles ?? 0;
    const skippedPart = formatSkippedPart(skippedFiles);

    if (allFailures.length === 0) {
      this.writeNoViolations(scannedFiles, skippedFiles, skippedPart);
      return;
    }

    const byFile = groupFailuresByFile(allFailures, this.cwd);
    const sortedFilePaths = Array.from(byFile.keys()).sort();
    const { errorCount, warningCount } = countSeverities(allFailures);
    const cleanFiles = scannedFiles - byFile.size - skippedFiles;

    if (cleanFiles > 0) {
      this.writeCleanFilesSummary(cleanFiles, byFile.size, skippedPart);
    }

    this.out.write('');
    if (this.quiet) {
      this.writeSummaryFooter(errorCount, warningCount);
      return;
    }

    this.writeDiagnosticBlocks(byFile, sortedFilePaths, allFailures.length);
    this.writeSummaryFooter(errorCount, warningCount);
  }

  private writeNoViolations(
    scannedFiles: number,
    skippedFiles: number,
    skippedPart: string
  ): void {
    if (scannedFiles > 0) {
      const cleanFiles = scannedFiles - skippedFiles;
      this.out.write(
        `${pc.green('❯')} ${pc.bold(cleanFiles.toLocaleString() + ' files')}  ${pc.dim('no issues')}${skippedPart}`
      );
    } else {
      this.out.write(pc.green('❯ No violations found'));
    }
    if (this.lastSummary) {
      this.out.write(buildPassLine(this.lastSummary));
    }
  }

  private writeCleanFilesSummary(
    cleanFiles: number,
    violatedFileCount: number,
    skippedPart: string
  ): void {
    const violationPart =
      violatedFileCount > 0
        ? `  ${pc.red('✗')} ${pc.red(`${violatedFileCount.toLocaleString()} files with violations`)}`
        : '';
    this.out.write(
      `${pc.green('❯')} ${pc.bold(cleanFiles.toLocaleString() + ' files')}  ${pc.dim('no issues')}${violationPart}${skippedPart}`
    );
  }

  private writeDiagnosticBlocks(
    byFile: ReadonlyMap<string, RuleFailure[]>,
    sortedFilePaths: readonly string[],
    total: number
  ): void {
    this.out.write(buildViolationsDivider());
    const renderContext = {
      out: this.out,
      sourceReader: this.sourceReader,
      noRecommendation: this.noRecommendation,
    };
    if (this.compact) {
      renderCompactBlocks(byFile, sortedFilePaths, renderContext);
    } else {
      renderRichBlocks({ byFile, sortedFilePaths, total }, renderContext);
    }
  }

  private writeSummaryFooter(errorCount: number, warningCount: number): void {
    this.out.write(
      pc.bold(buildSummaryLine(errorCount, warningCount, this.lastSummary))
    );
    this.out.write(buildProblemNextAction());
  }

  summary(stats: ResultSummary): void {
    this.lastSummary = stats;
    this.out.write(formatInfoMessage(`❯ ${buildAnalysisSummary(stats)}`));
  }

  error(error: Error): void {
    this.out.error(pc.red('× Analysis failed'));
    this.out.error(error.message);

    const guidance = guidanceForError(error.message);
    if (guidance) {
      this.out.error(pc.dim(guidance));
    }
  }

  step(message: string): void {
    this.out.write(formatStepMessage(message));
  }

  info(message: string): void {
    this.out.write(formatInfoMessage(message));
  }

  clearLine(): void {}

  debug(_message: string): void {}

  parseErrors(errors: ReadonlyArray<ParseError>): void {
    if (errors.length === 0) return;
    this.out.write(pc.red(`\nParse Errors (${errors.length}):`));
    for (const parseError of errors) {
      this.out.write(pc.red(`  ${parseError.filePath}: ${parseError.message}`));
    }
  }

  private extractAllFailures(
    results: ReadonlyArray<RuleResult>
  ): RuleFailure[] {
    return results.flatMap((result) => [...result.failures]);
  }
}
