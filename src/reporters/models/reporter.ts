import type {
  BaselineReport,
  CacheInfo,
  ConfigReport,
  FileSystemPort,
  HealthReport,
  InitResult,
  RuleResult,
} from '../../core/index.js';
import type { SourceReader } from './output.js';
import type { ResultSummary } from './result-summary.js';

export type ReporterFormat = 'console' | 'json' | 'html' | 'ui' | 'sarif';

export interface ConsoleReporterOptions {
  readonly compact?: boolean;

  readonly outputPath?: string;

  readonly phaseStream?: NodeJS.WriteStream;

  readonly quiet?: boolean;

  readonly noRecommendation?: boolean;

  readonly sourceReader?: SourceReader;

  readonly fileSystem?: FileSystemPort;

  readonly cwd?: string;
}

export interface AnalysisReporter {
  report(results: ReadonlyArray<RuleResult>): void;

  error(error: Error): void;

  parseErrors(errors: ReadonlyArray<ParseError>): void;
}

export interface ProgressReporter {
  summary(stats: ResultSummary): void;

  step(message: string): void;

  info(message: string): void;

  debug(message: string): void;

  clearLine?(): void;
}

export type Reporter = AnalysisReporter & ProgressReporter;

export interface ConfigReporter {
  reportConfig(report: ConfigReport): void;

  renderInitResult(result: InitResult): void;

  renderHealthReport(report: HealthReport): void;
}

export interface BaselineReporter {
  renderBaseline(report: BaselineReport): void;
}

export interface CacheReporter {
  renderClearResult(type: 'ast' | 'config' | 'results' | 'all'): void;

  renderCacheInfo(info: CacheInfo): void;
}

export interface ParseError {
  readonly filePath: string;
  readonly message: string;
}

export interface RulesReporterOptions {
  preset?: string;
}
