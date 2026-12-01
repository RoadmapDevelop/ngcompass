import type { RuleFailure, RuleResult, RuleSeverity } from '../../core/index.js';
import { getAnalysisStatus } from '../formatting/analysis-status.js';
import { processOutput } from '../formatting/output.js';
import type {
  ReporterOutput,
  DiagnosticMessage,
  FileDiagnosticResult,
  ParseError,
  Reporter,
  ResultSummary,
} from '../models/index.js';
import { compareByPosition, isErrorSeverity } from '../formatting/severity-utils.js';

const JSON_SEVERITY_ERROR = 2 as const;
const JSON_SEVERITY_WARNING = 1 as const;

function toJsonSeverity(severity: RuleSeverity): 1 | 2 {
  return isErrorSeverity(severity)
    ? JSON_SEVERITY_ERROR
    : JSON_SEVERITY_WARNING;
}

function toDiagnosticMessage(failure: RuleFailure): DiagnosticMessage {
  return {
    ruleId: failure.ruleName,
    severity: toJsonSeverity(failure.severity),
    message: failure.message,
    line: failure.line,
    column: failure.column,
  };
}

function appendFileMessages(
  byFile: Map<string, DiagnosticMessage[]>,
  failures: readonly RuleFailure[]
): void {
  for (const failure of failures) {
    const message = toDiagnosticMessage(failure);
    const existing = byFile.get(failure.filePath);
    if (existing) existing.push(message);
    else byFile.set(failure.filePath, [message]);
  }
}

function groupMessagesByFile(
  results: readonly RuleResult[]
): Map<string, DiagnosticMessage[]> {
  const byFile = new Map<string, DiagnosticMessage[]>();
  for (const result of results) {
    appendFileMessages(byFile, result.failures);
  }
  return byFile;
}

function toFileDiagnosticResult(
  filePath: string,
  messages: DiagnosticMessage[]
): FileDiagnosticResult {
  let errorCount = 0;
  let warningCount = 0;
  for (const m of messages) {
    if (m.severity === JSON_SEVERITY_ERROR) errorCount++;
    else warningCount++;
  }
  return { filePath, messages, errorCount, warningCount };
}

function toJsonOutput(results: readonly RuleResult[]): FileDiagnosticResult[] {
  const byFile = groupMessagesByFile(results);
  return Array.from(byFile.entries())
    .sort(([pathA], [pathB]) => pathA.localeCompare(pathB))
    .map(([filePath, messages]) =>
      toFileDiagnosticResult(filePath, [...messages].sort(compareByPosition))
    );
}

function countViolations(results: readonly RuleResult[]): number {
  let count = 0;
  for (const result of results) count += result.failures.length;
  return count;
}

export class JsonReporter implements Reporter {
  private readonly accumulatedResults: RuleResult[] = [];
  private readonly accumulatedParseErrors: ParseError[] = [];

  constructor(private readonly out: ReporterOutput = processOutput) {}

  report(results: ReadonlyArray<RuleResult>): void {
    for (const result of results) this.accumulatedResults.push(result);
  }

  summary(stats: ResultSummary): void {
    const status = getAnalysisStatus(stats);
    this.out.write(
      JSON.stringify(
        {
          summary: {
            status: status.status,
            statusLabel: status.label,
            totalViolations: countViolations(this.accumulatedResults),
            totalErrors: stats.totalErrors,
            totalWarnings: stats.totalWarnings,
            totalFiles: stats.totalFiles,
            scannedFiles: stats.scannedFiles,
            discoveredFiles: stats.discoveredFiles,
            totalTasks: stats.totalTasks,
            cachedTasks: stats.cachedTasks,
            duration: stats.duration,
            failOnSeverity: stats.failOnSeverity,
            maxWarnings: stats.maxWarnings,
            skippedFiles: stats.skippedFiles ?? 0,
            skippedFilePaths: stats.skippedFilePaths ?? [],
            parseErrorCount: this.accumulatedParseErrors.length,
          },
          results: toJsonOutput(this.accumulatedResults),
          parseErrors: this.accumulatedParseErrors,
        },
        null,
        2
      )
    );
  }

  error(err: Error): void {
    this.out.error(JSON.stringify({ error: err.message }, null, 2));
  }

  parseErrors(errors: ReadonlyArray<ParseError>): void {
    for (const error of errors) this.accumulatedParseErrors.push(error);
  }

  step(_message: string): void {}
  info(_message: string): void {}
  debug(_message: string): void {}
}
