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

export interface HtmlReporterOptions extends HtmlReporterIo {
  readonly autoOpen?: boolean;
}

function resolveSourceReader(io?: HtmlReporterIo): SourceReader {
  if (io?.sourceReader) return io.sourceReader;
  if (io?.fileSystem) return createFileSystemSourceReader(io.fileSystem);
  return defaultSourceReader;
}

function resolveWriteReportSync(
  io?: HtmlReporterIo
): ((filePath: string, content: string) => void) | undefined {
  if (io?.writeFileSync) return io.writeFileSync;
  const fsWrite = io?.fileSystem?.writeFileSync;
  return fsWrite ? (p, c) => fsWrite(p, c) : undefined;
}

function resolveFileExistsSync(
  io?: HtmlReporterIo
): ((filePath: string) => boolean) | undefined {
  if (io?.fileExistsSync) return io.fileExistsSync;
  const fsExists = io?.fileSystem?.existsSync;
  return fsExists ? (p) => fsExists(p) : undefined;
}

export class HtmlReporter implements Reporter {
  private readonly accumulatedResults: RuleResult[] = [];
  private readonly accumulatedParseErrors: ParseError[] = [];
  private readonly autoOpen: boolean;
  private readonly sourceReader: SourceReader;
  private readonly writeReportSync?: (filePath: string, content: string) => void;
  private readonly fileExistsSync?: (filePath: string) => boolean;

  constructor(
    private readonly outputPath: string = DEFAULT_OUTPUT_PATH,
    private readonly out: ReporterOutput = processOutput,
    options?: boolean | HtmlReporterOptions
  ) {
    const resolved =
      typeof options === 'boolean' ? { autoOpen: options } : options;
    this.autoOpen = resolved?.autoOpen ?? false;
    this.sourceReader = resolveSourceReader(resolved);
    this.writeReportSync = resolveWriteReportSync(resolved);
    this.fileExistsSync = resolveFileExistsSync(resolved);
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
    const html = buildHtml({
      results: this.accumulatedResults,
      parseErrors: this.accumulatedParseErrors,
      summary: stats,
      generatedAt: new Date(),
      sourceReader: this.sourceReader,
    });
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
