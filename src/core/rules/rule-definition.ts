/**
 * @fileoverview Self-contained RuleDefinition<TOptions> and single-pass RuleVisitor contracts.
 *
 * Designed per architecture-redesign.md and GUIDELINES.md §7–8:
 *  - Rules declare exact inputs via typed CapabilityRequirement tokens.
 *  - RuleCreationContext exposes only prepared capabilities and report() (no fs, console, or globals).
 *  - Single-pass streaming dispatch (streamType + onNode) avoids per-rule AST traversals.
 */
import type {
  CapabilityRequirement,
  CapabilityToken,
} from '../capabilities/capability-token.js';
import type {
  AnalysisKind,
  DiagnosticCategory,
  DiagnosticConfidence,
  DiagnosticSeverity,
  MigrationMetadata,
} from '../diagnostics/diagnostic.js';
import type {
  DiagnosticFix,
  RelatedLocation,
  SourceLocation,
} from '../diagnostics/source-location.js';
import type {
  RuleDependencyType,
  RuleFilePatterns,
} from '../models/rule-metadata.js';

export interface FrameworkVersionConstraint {
  readonly id: string;
  readonly minVersion?: string;
  readonly maxVersion?: string;
}

export interface CoreRuleMetadata {
  readonly id: string;
  readonly description: string;
  readonly category: DiagnosticCategory;
  readonly defaultSeverity: DiagnosticSeverity;
  readonly tags: readonly string[];
  readonly presets?: readonly string[];
  /** Optional per-preset severity overrides when a preset promotes/demotes defaultSeverity. */
  readonly presetSeverities?: Readonly<Record<string, DiagnosticSeverity>>;
  readonly analysisKind: AnalysisKind;
  readonly confidence?: DiagnosticConfidence;
  readonly recommendation?: string;
  readonly codeExample?: string;
  readonly docsUrl?: string;
  readonly migration?: MigrationMetadata;
  readonly deprecated?: boolean;
}

export interface RuleRequirements {
  readonly capabilities: readonly CapabilityRequirement<unknown>[];
  /** Optional single-pass node stream identifiers observed by this rule. */
  readonly streamTypes?: readonly string[];
  readonly dependencyType?: RuleDependencyType;
  readonly filePatterns?: RuleFilePatterns;
  readonly framework?: FrameworkVersionConstraint;
}

export interface CapabilityReader {
  get<T>(token: CapabilityToken<T>): T | undefined;
  require<T>(token: CapabilityToken<T>): T;
  has(token: CapabilityToken<unknown>): boolean;
}

export interface DiagnosticReportInput {
  readonly message: string;
  readonly location: SourceLocation;
  readonly severity?: DiagnosticSeverity;
  readonly suggestion?: string;
  readonly relatedLocations?: readonly RelatedLocation[];
  readonly fix?: DiagnosticFix;
  readonly migration?: MigrationMetadata;
  readonly codeExample?: string;
  readonly confidence?: DiagnosticConfidence;
}

export interface RuleCreationContext<
  TOptions = Readonly<Record<string, unknown>>,
> {
  readonly ruleId: string;
  readonly severity: DiagnosticSeverity;
  readonly options: TOptions;
  readonly filePath: string;
  readonly capabilities: CapabilityReader;
  report(input: DiagnosticReportInput): void;
}

/**
 * Allocation-minimal single-pass observer returned by RuleDefinition.create().
 */
export interface RuleVisitor<TNode = unknown> {
  readonly streamType?: string;
  onNode?(node: TNode): void;
  onFile?(): void;
  onComplete?(): void;
}

export interface RuleDefinition<
  TOptions = Readonly<Record<string, unknown>>,
  TNode = unknown,
> {
  readonly id: string;
  readonly meta: CoreRuleMetadata;
  readonly requirements: RuleRequirements;
  readonly defaultOptions?: TOptions;
  validateOptions?(raw: unknown): TOptions;
  create(context: RuleCreationContext<TOptions>): RuleVisitor<TNode>;
}

/**
 * Validates and freezes top-level RuleDefinition metadata alignment.
 */
export function defineRule<
  TOptions = Readonly<Record<string, unknown>>,
  TNode = unknown,
>(
  definition: RuleDefinition<TOptions, TNode>
): RuleDefinition<TOptions, TNode> {
  if (!definition.id || definition.id.trim().length === 0) {
    throw new Error('RuleDefinition id must be a non-empty string.');
  }
  if (definition.id !== definition.meta.id) {
    throw new Error(
      `RuleDefinition id "${definition.id}" does not match meta.id "${definition.meta.id}".`
    );
  }
  return definition;
}

/**
 * Type-erases a strongly typed RuleDefinition for storage in heterogeneous
 * rule catalogs and registries.
 */
export function eraseRuleDefinition<TOptions, TNode>(
  definition: RuleDefinition<TOptions, TNode>
): RuleDefinition<unknown, unknown> {
  return definition as unknown as RuleDefinition<unknown, unknown>;
}

/**
 * Creates a pure, in-memory CapabilityReader backed by a Map of token ID -> artifact.
 */
export function createCapabilityReader(
  artifacts: ReadonlyMap<string, unknown>
): CapabilityReader {
  return {
    get: <T>(token: CapabilityToken<T>): T | undefined =>
      artifacts.get(token.id) as T | undefined,
    require: <T>(token: CapabilityToken<T>): T => {
      if (!artifacts.has(token.id)) {
        throw new Error(
          `Required capability "${token.id}@${token.version}" was not provided in RuleCreationContext.`
        );
      }
      return artifacts.get(token.id) as T;
    },
    has: (token: CapabilityToken<unknown>): boolean => artifacts.has(token.id),
  };
}
