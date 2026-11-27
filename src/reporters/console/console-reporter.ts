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
    sourceReader?: SourceReader,
    cwd: string = process.cwd()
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
    this.cwd = cwd;
  }

  report(results: ReadonlyArray<RuleResult>): void {
    const allFailures = this.extractAllFailures(results);
    const scannedFiles =
      this.lastSummary?.discoveredFiles ?? this.lastSummary?.scannedFiles ?? 0;
    const skippedFiles = this.lastSummary?.skippedFiles ?? 0;
    const skippedPart =
      skippedFiles > 0
        ? `  ${pc.yellow('⊘')} ${pc.yellow(`${skippedFiles.toLocaleString()} files skipped`)}`
        : '';

    if (allFailures.length === 0) {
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
      return;
    }

    const byFile = groupFailuresByFile(allFailures, this.cwd);
    const sortedFilePaths = Array.from(byFile.keys()).sort();
    const { errorCount, warningCount } = countSeverities(allFailures);

    const cleanFiles = scannedFiles - byFile.size - skippedFiles;
    if (cleanFiles > 0) {
      const violationPart =
        byFile.size > 0
          ? `  ${pc.red('✗')} ${pc.red(`${byFile.size.toLocaleString()} files with violations`)}`
          : '';
      this.out.write(
        `${pc.green('❯')} ${pc.bold(cleanFiles.toLocaleString() + ' files')}  ${pc.dim('no issues')}${violationPart}${skippedPart}`
      );
    }

    this.out.write('');

    if (this.quiet) {
      this.out.write(
        pc.bold(buildSummaryLine(errorCount, warningCount, this.lastSummary))
      );
      this.out.write(buildProblemNextAction());
      return;
    }

    this.out.write(buildViolationsDivider());
    const renderContext = {
      out: this.out,
      sourceReader: this.sourceReader,
      noRecommendation: this.noRecommendation,
    };
    if (this.compact) {
      renderCompactBlocks(byFile, sortedFilePaths, renderContext);
    } else {
      renderRichBlocks(
        byFile,
        sortedFilePaths,
        allFailures.length,
        renderContext
      );
    }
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
