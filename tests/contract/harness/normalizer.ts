/**
 * @fileoverview Deterministic normalizers for diagnostics, JSON, SARIF, and CLI rules output.
 */
import crypto from 'node:crypto';
import path from 'node:path';

export interface NormalizedDiagnostic {
  readonly ruleId: string;
  readonly severity: 'error' | 'warning';
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
  readonly fingerprint: string;
}

export interface NormalizedJsonFileEntry {
  readonly filePath: string;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly messages: readonly {
    readonly ruleId: string;
    readonly severity: 1 | 2;
    readonly message: string;
    readonly line: number;
    readonly column: number;
  }[];
}

export interface NormalizedJsonReport {
  readonly summary: {
    readonly status: string;
    readonly statusLabel: string;
    readonly totalViolations: number;
    readonly totalErrors: number;
    readonly totalWarnings: number;
    readonly totalFiles: number;
    readonly scannedFiles: number;
    readonly discoveredFiles: number;
    readonly totalTasks: number;
    readonly cachedTasks?: number;
    readonly duration: '<DURATION>';
    readonly failOnSeverity?: string;
    readonly maxWarnings?: number;
    readonly skippedFiles: number;
    readonly skippedFilePaths: readonly string[];
    readonly parseErrorCount: number;
  };
  readonly results: readonly NormalizedJsonFileEntry[];
  readonly parseErrors: readonly {
    readonly filePath: string;
    readonly message: string;
  }[];
}

export interface ParsedRuleListEntry {
  readonly index: number;
  readonly severity: string;
  readonly ruleId: string;
  readonly category: string;
}

const RULE_LINE_RE =
  /^\s*(\d+)\.\s+(error|warn|warning|off|info|hint)\s+(\S+)\s+(\S+)\s*$/;

export function toPosixPath(value: string): string {
  return value.replace(/\\/g, '/');
}

export function normalizePathToWorkspace(
  filePath: string,
  workspaceDir: string
): string {
  const rel = path.relative(workspaceDir, filePath);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    return toPosixPath(rel);
  }
  return toPosixPath(filePath);
}

export function normalizeWorkspaceText(
  text: string,
  workspaceDir: string
): string {
  const posixRoot = toPosixPath(workspaceDir);
  const escapedNative = workspaceDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedPosix = posixRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .replace(/\r\n/g, '\n')
    .replace(new RegExp(escapedNative, 'gi'), '<WORKSPACE>')
    .replace(new RegExp(escapedPosix, 'gi'), '<WORKSPACE>');
}

export function computeDiagnosticFingerprint(
  entry: Omit<NormalizedDiagnostic, 'fingerprint'>
): string {
  const payload = [
    entry.ruleId,
    entry.severity,
    entry.file,
    String(entry.line),
    String(entry.column),
    entry.message,
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Expected object for ${label}`);
  }
  return value as Record<string, unknown>;
}

export function normalizeJsonReport(
  raw: unknown,
  workspaceDir: string
): NormalizedJsonReport {
  const root = asRecord(raw, 'jsonReport');
  const summary = asRecord(root.summary, 'jsonReport.summary');
  const results = Array.isArray(root.results) ? root.results : [];
  const parseErrors = Array.isArray(root.parseErrors) ? root.parseErrors : [];
  const skippedPaths = Array.isArray(summary.skippedFilePaths)
    ? summary.skippedFilePaths.map((entry) =>
        normalizePathToWorkspace(String(entry), workspaceDir)
      )
    : [];

  return {
    summary: {
      status: String(summary.status),
      statusLabel: String(summary.statusLabel),
      totalViolations: Number(summary.totalViolations),
      totalErrors: Number(summary.totalErrors),
      totalWarnings: Number(summary.totalWarnings),
      totalFiles: Number(summary.totalFiles),
      scannedFiles: Number(summary.scannedFiles),
      discoveredFiles: Number(summary.discoveredFiles),
      totalTasks: Number(summary.totalTasks),
      ...(typeof summary.cachedTasks === 'number'
        ? { cachedTasks: summary.cachedTasks }
        : {}),
      duration: '<DURATION>',
      ...(typeof summary.failOnSeverity === 'string'
        ? { failOnSeverity: summary.failOnSeverity }
        : {}),
      ...(typeof summary.maxWarnings === 'number'
        ? { maxWarnings: summary.maxWarnings }
        : {}),
      skippedFiles: Number(summary.skippedFiles ?? 0),
      skippedFilePaths: skippedPaths,
      parseErrorCount: Number(summary.parseErrorCount ?? 0),
    },
    results: results.map((entry) => {
      const fileEntry = asRecord(entry, 'jsonReport.results[]');
      const messages = Array.isArray(fileEntry.messages)
        ? fileEntry.messages
        : [];
      return {
        filePath: normalizePathToWorkspace(
          String(fileEntry.filePath),
          workspaceDir
        ),
        errorCount: Number(fileEntry.errorCount),
        warningCount: Number(fileEntry.warningCount),
        messages: messages.map((msg) => {
          const item = asRecord(msg, 'jsonReport.results[].messages[]');
          return {
            ruleId: String(item.ruleId),
            severity: Number(item.severity) === 2 ? 2 : 1,
            message: normalizeWorkspaceText(String(item.message), workspaceDir),
            line: Number(item.line),
            column: Number(item.column),
          };
        }),
      };
    }),
    parseErrors: parseErrors.map((entry) => {
      const item = asRecord(entry, 'jsonReport.parseErrors[]');
      return {
        filePath: normalizePathToWorkspace(String(item.filePath), workspaceDir),
        message: normalizeWorkspaceText(String(item.message), workspaceDir),
      };
    }),
  };
}

export function extractNormalizedDiagnostics(
  report: NormalizedJsonReport
): readonly NormalizedDiagnostic[] {
  const diagnostics: NormalizedDiagnostic[] = [];
  for (const fileEntry of report.results) {
    for (const msg of fileEntry.messages) {
      const base = {
        ruleId: msg.ruleId,
        severity: msg.severity === 2 ? ('error' as const) : ('warning' as const),
        file: fileEntry.filePath,
        line: msg.line,
        column: msg.column,
        message: msg.message,
      };
      diagnostics.push({
        ...base,
        fingerprint: computeDiagnosticFingerprint(base),
      });
    }
  }
  return diagnostics;
}

export function normalizeSarifReport(
  raw: unknown,
  workspaceDir: string
): Record<string, unknown> {
  const normalizedText = normalizeWorkspaceText(
    JSON.stringify(raw),
    workspaceDir
  );
  const parsed = JSON.parse(normalizedText) as Record<string, unknown>;
  const runs = Array.isArray(parsed.runs) ? parsed.runs : [];
  for (const runEntry of runs) {
    const run = asRecord(runEntry, 'sarif.runs[]');
    const results = Array.isArray(run.results) ? run.results : [];
    for (const resEntry of results) {
      const res = asRecord(resEntry, 'sarif.runs[].results[]');
      const locations = Array.isArray(res.locations) ? res.locations : [];
      for (const locEntry of locations) {
        const loc = asRecord(locEntry, 'sarif.location');
        const phys = asRecord(loc.physicalLocation, 'sarif.physicalLocation');
        const artifact = asRecord(
          phys.artifactLocation,
          'sarif.artifactLocation'
        );
        if (typeof artifact.uri === 'string') {
          artifact.uri = normalizePathToWorkspace(artifact.uri, workspaceDir);
        }
      }
    }
  }
  return parsed;
}

export function parseRulesListOutput(
  stdout: string
): readonly ParsedRuleListEntry[] {
  const entries: ParsedRuleListEntry[] = [];
  for (const rawLine of stdout.replace(/\r\n/g, '\n').split('\n')) {
    const match = RULE_LINE_RE.exec(rawLine);
    if (!match) continue;
    entries.push({
      index: Number(match[1]),
      severity: match[2],
      ruleId: match[3],
      category: match[4],
    });
  }
  return entries;
}
