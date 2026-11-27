import path from 'node:path';
import process from 'node:process';
import type { FileSystemPort, RuleResult } from '../../core/index.js';
import {
  createFileSystemSourceReader,
  defaultSourceReader,
} from '../formatting/code-frame.js';
import { processOutput } from '../formatting/output.js';
import type {
  ParseError,
  Reporter,
  ReporterOutput,
  ResultSummary,
  SourceReader,
} from '../models/index.js';
import { openInBrowser } from './browser-launch.js';
import { buildHtml } from './template.js';

const DEFAULT_OUTPUT_PATH = 'ngcompass-report.html';

export interface HtmlReporterIo {
  readonly sourceReader?: SourceReader;
  readonly fileSystem?: FileSystemPort;
  readonly writeFileSync?: (filePath: string, content: string) => void;
  readonly fileExistsSync?: (filePath: string) => boolean;
}

export class HtmlReporter implements Reporter {
  private readonly accumulatedResults: RuleResult[] = [];
  private readonly accumulatedParseErrors: ParseError[] = [];
  private readonly sourceReader: SourceReader;
  private readonly writeReportSync?: (filePath: string, content: string) => void;
  private readonly fileExistsSync?: (filePath: string) => boolean;

  constructor(
    private readonly outputPath: string = DEFAULT_OUTPUT_PATH,
    private readonly out: ReporterOutput = processOutput,
    private readonly autoOpen: boolean = false,
    io?: HtmlReporterIo
  ) {
    this.sourceReader =
      io?.sourceReader ??
      (io?.fileSystem
        ? createFileSystemSourceReader(io.fileSystem)
        : defaultSourceReader);
    this.writeReportSync =
      io?.writeFileSync ??
      (io?.fileSystem?.writeFileSync
        ? (p, c) => io.fileSystem!.writeFileSync!(p, c)
        : undefined);
    this.fileExistsSync =
      io?.fileExistsSync ??
      (io?.fileSystem?.existsSync
        ? (p) => io.fileSystem!.existsSync!(p)
        : undefined);
  }

  report(results: ReadonlyArray<RuleResult>): void {
    for (const result of results) this.accumulatedResults.push(result);
  }

  parseErrors(errors: ReadonlyArray<ParseError>): void {
    for (const error of errors) this.accumulatedParseErrors.push(error);
  }

  error(error: Error): void {
    this.out.error(`[ngcompass] Error: ${error.message}`);
  }

  summary(stats: ResultSummary): void {
    const html = buildHtml(
      this.accumulatedResults,
      this.accumulatedParseErrors,
      stats,
      new Date(),
      this.sourceReader
    );
    const absPath = path.resolve(process.cwd(), this.outputPath);

    try {
      if (this.writeReportSync) {
        this.writeReportSync(absPath, html);
      } else {
        this.out.write(html);
      }
      this.out.error(
        `\n\u2713 Report saved: ${path.relative(process.cwd(), absPath) || absPath}\n`
      );
      if (this.autoOpen) openInBrowser(absPath, this.fileExistsSync);
    } catch (writeErr: unknown) {
      this.out.error(
        `[ngcompass] Failed to write report to ${absPath}: ${writeErr instanceof Error ? writeErr.message : String(writeErr)}`
      );
    }
  }

  step(_message: string): void {}
  info(_message: string): void {}
  debug(_message: string): void {}
}
