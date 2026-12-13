/**
 * @fileoverview Core immutable AnalysisRequest and CoreAnalysisResult contracts.
 *
 * Coexists alongside the legacy AnalysisResult in models/analysis-result.ts so
 * existing consumers keep 100% compatibility while the kernel migrates.
 */
import type { ParseError } from '../errors.js';
import type { Diagnostic, DiagnosticSeverity } from './diagnostic.js';

export type AnalysisScope =
  | { readonly kind: 'all' }
  | { readonly kind: 'files'; readonly files: readonly string[] }
  | { readonly kind: 'changed'; readonly baseRef?: string };

export interface AnalysisRuleSelection {
  readonly ruleId: string;
  readonly severity: DiagnosticSeverity;
  readonly options?: Readonly<Record<string, unknown>>;
}

export interface AnalysisRequest {
  readonly workspaceRoot: string;
  readonly scope: AnalysisScope;
  readonly rules: readonly AnalysisRuleSelection[];
  readonly skipTypeCheck?: boolean;
  readonly force?: boolean;
  readonly maxWorkers?: number;
  readonly configHash?: string;
  readonly profile?: string;
}

export interface AnalysisRunStats {
  readonly totalFiles: number;
  readonly totalDiagnostics: number;
  readonly totalErrors: number;
  readonly totalWarnings: number;
  readonly totalInfo: number;
  readonly durationMs: number;
  readonly cacheHitRate?: number;
}

export interface CoreAnalysisResult {
  readonly diagnostics: readonly Diagnostic[];
  readonly parseErrors: readonly ParseError[];
  readonly stats: AnalysisRunStats;
  readonly frameworkId?: string;
}
