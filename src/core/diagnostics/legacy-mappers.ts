/**
 * @fileoverview Pure bidirectional compatibility mappers between legacy
 * RuleFailure/RuleResult/AnalysisResult shapes and core Diagnostic/CoreAnalysisResult.
 */
import type { AnalysisResult } from '../models/analysis-result.js';
import type { RuleSeverity } from '../models/rule-config.js';
import type { RuleFailure, RuleResult } from '../models/rule-result.js';
import type { CoreAnalysisResult } from './analysis-contracts.js';
import type {
  AnalysisKind,
  Diagnostic,
  DiagnosticCategory,
  DiagnosticConfidence,
  DiagnosticSeverity,
} from './diagnostic.js';
import { computeDiagnosticFingerprint } from './fingerprint.js';

export interface LegacyDiagnosticMappingOptions {
  readonly category?: DiagnosticCategory;
  readonly tags?: readonly string[];
  readonly confidence?: DiagnosticConfidence;
  readonly analysisKind?: AnalysisKind;
  readonly engine?: string;
  readonly provider?: string;
  readonly taskId?: string;
  readonly cached?: boolean;
}

export interface LegacyRuleMetadataLookup {
  (ruleId: string): LegacyDiagnosticMappingOptions | undefined;
}

function toDiagnosticSeverity(severity: RuleSeverity): DiagnosticSeverity {
  if (severity === 'error') return 'error';
  if (severity === 'warn') return 'warn';
  return 'info';
}

function toRuleSeverity(severity: DiagnosticSeverity): RuleSeverity {
  return severity === 'error' ? 'error' : 'warn';
}

function buildLegacyProvenance(
  failure: RuleFailure,
  options: LegacyDiagnosticMappingOptions
): Diagnostic['provenance'] {
  return {
    engine: options.engine ?? 'ngcompass',
    ...(options.provider !== undefined ? { provider: options.provider } : {}),
    ...(options.taskId !== undefined ? { taskId: options.taskId } : {}),
    ...(failure.codeExample !== undefined
      ? { codeExample: failure.codeExample }
      : {}),
    ...(options.cached !== undefined ? { cached: options.cached } : {}),
  };
}

/**
 * Converts a legacy RuleFailure into an immutable core Diagnostic with a deterministic fingerprint.
 */
export function ruleFailureToDiagnostic(
  failure: RuleFailure,
  options: LegacyDiagnosticMappingOptions = {}
): Diagnostic {
  const severity = toDiagnosticSeverity(failure.severity);
  const fingerprint = computeDiagnosticFingerprint({
    ruleId: failure.ruleName,
    severity,
    file: failure.filePath,
    line: failure.line,
    column: failure.column,
    message: failure.message,
  });

  return {
    fingerprint,
    ruleId: failure.ruleName,
    severity,
    category: options.category ?? 'best-practice',
    tags: options.tags ?? [],
    confidence: options.confidence ?? 'high',
    analysisKind: options.analysisKind ?? 'syntax',
    message: failure.message,
    ...(failure.fix !== undefined ? { suggestion: failure.fix } : {}),
    location: {
      file: failure.filePath,
      line: failure.line,
      column: failure.column,
    },
    relatedLocations: [],
    provenance: buildLegacyProvenance(failure, options),
  };
}

/**
 * Converts a core Diagnostic back into a legacy RuleFailure for existing reporters and baseline matching.
 */
export function diagnosticToRuleFailure(diagnostic: Diagnostic): RuleFailure {
  const fix =
    diagnostic.suggestion ??
    diagnostic.fix?.preview ??
    diagnostic.fix?.description;
  const codeExample = diagnostic.provenance.codeExample;

  return {
    filePath: diagnostic.location.file,
    message: diagnostic.message,
    line: diagnostic.location.line,
    column: diagnostic.location.column,
    severity: toRuleSeverity(diagnostic.severity),
    ruleName: diagnostic.ruleId,
    ...(fix !== undefined ? { fix } : {}),
    ...(codeExample !== undefined ? { codeExample } : {}),
  };
}

/**
 * Converts grouped legacy RuleResult[] into flat core Diagnostic[].
 */
export function ruleResultsToDiagnostics(
  results: readonly RuleResult[],
  lookup?: LegacyRuleMetadataLookup
): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  for (const result of results) {
    const baseOptions = lookup?.(result.ruleName);
    const options: LegacyDiagnosticMappingOptions = {
      ...baseOptions,
      ...(result.taskId !== undefined ? { taskId: result.taskId } : {}),
    };

    for (const failure of result.failures) {
      diagnostics.push(ruleFailureToDiagnostic(failure, options));
    }
  }

  return diagnostics;
}

/**
 * Groups core Diagnostic[] back into legacy RuleResult[] preserving rule and taskId grouping.
 */
export function diagnosticsToRuleResults(
  diagnostics: readonly Diagnostic[]
): readonly RuleResult[] {
  const groups = new Map<
    string,
    { ruleName: string; taskId?: string; failures: RuleFailure[] }
  >();

  for (const diagnostic of diagnostics) {
    const taskId = diagnostic.provenance.taskId;
    const key = `${diagnostic.ruleId}\0${taskId ?? ''}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        ruleName: diagnostic.ruleId,
        ...(taskId !== undefined ? { taskId } : {}),
        failures: [],
      };
      groups.set(key, group);
    }
    group.failures.push(diagnosticToRuleFailure(diagnostic));
  }

  return [...groups.values()].map((group) => ({
    ruleName: group.ruleName,
    failures: group.failures,
    ...(group.taskId !== undefined ? { taskId: group.taskId } : {}),
  }));
}

/**
 * Converts a legacy AnalysisResult into a CoreAnalysisResult.
 */
export function analysisResultToCoreResult(
  legacy: AnalysisResult,
  options?: {
    readonly lookup?: LegacyRuleMetadataLookup;
    readonly frameworkId?: string;
  }
): CoreAnalysisResult {
  const diagnostics = ruleResultsToDiagnostics(legacy.results, options?.lookup);
  const totalInfo = diagnostics.filter((d) => d.severity === 'info').length;

  return {
    diagnostics,
    parseErrors: legacy.parseErrors,
    stats: {
      totalFiles: legacy.stats.totalFiles,
      totalDiagnostics: diagnostics.length,
      totalErrors: legacy.stats.totalErrors,
      totalWarnings: legacy.stats.totalWarnings,
      totalInfo,
      durationMs: legacy.stats.duration,
      ...(legacy.stats.cacheHitRate !== undefined
        ? { cacheHitRate: legacy.stats.cacheHitRate }
        : {}),
    },
    ...(options?.frameworkId !== undefined
      ? { frameworkId: options.frameworkId }
      : {}),
  };
}

/**
 * Converts a CoreAnalysisResult back into a legacy AnalysisResult.
 */
export function coreResultToAnalysisResult(
  core: CoreAnalysisResult
): AnalysisResult {
  return {
    results: diagnosticsToRuleResults(core.diagnostics),
    parseErrors: core.parseErrors,
    stats: {
      totalFiles: core.stats.totalFiles,
      totalErrors: core.stats.totalErrors,
      totalWarnings: core.stats.totalWarnings,
      duration: core.stats.durationMs,
      ...(core.stats.cacheHitRate !== undefined
        ? { cacheHitRate: core.stats.cacheHitRate }
        : {}),
    },
  };
}
