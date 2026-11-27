/**
 * @fileoverview Core immutable, framework-neutral Diagnostic contract.
 */
import type {
  DiagnosticFix,
  RelatedLocation,
  SourceLocation,
} from './source-location.js';

export type DiagnosticSeverity = 'error' | 'warn' | 'info';

export type DiagnosticConfidence = 'high' | 'medium' | 'low';

export type AnalysisKind =
  | 'syntax'
  | 'template'
  | 'style'
  | 'type-aware'
  | 'project'
  | 'external';

export type DiagnosticCategory =
  | 'correctness'
  | 'reactivity'
  | 'performance'
  | 'template'
  | 'security'
  | 'ssr'
  | 'modern-api'
  | 'modernization'
  | 'accessibility'
  | 'architecture'
  | 'testing'
  | 'best-practice'
  | 'code-smell';

export type MigrationTier = 'safe' | 'assisted' | 'manual';

export interface MigrationMetadata {
  readonly tier: MigrationTier;
  readonly schematic?: string;
  readonly command?: string;
  readonly targetAngularVersion?: string;
  readonly docsUrl?: string;
}

export interface DiagnosticProvenance {
  /** Producer engine identifier (e.g. 'ngcompass', 'oxlint', 'angular-eslint'). */
  readonly engine: string;
  /** Optional framework adapter or external provider identifier. */
  readonly provider?: string;
  /** Optional execution task identifier (preserved for legacy compatibility). */
  readonly taskId?: string;
  /** Optional example snippet associated with the diagnostic. */
  readonly codeExample?: string;
  /** Whether this diagnostic was served from a cached analysis artifact. */
  readonly cached?: boolean;
}

export interface Diagnostic {
  /** Deterministic SHA-256 hex fingerprint stable across platforms and runs. */
  readonly fingerprint: string;
  /** Stable rule identifier (e.g. 'no-document-access'). */
  readonly ruleId: string;
  readonly severity: DiagnosticSeverity;
  readonly category: DiagnosticCategory;
  readonly tags: readonly string[];
  readonly confidence: DiagnosticConfidence;
  readonly analysisKind: AnalysisKind;
  readonly message: string;
  readonly suggestion?: string;
  readonly location: SourceLocation;
  readonly relatedLocations: readonly RelatedLocation[];
  readonly fix?: DiagnosticFix;
  readonly migration?: MigrationMetadata;
  readonly provenance: DiagnosticProvenance;
}
