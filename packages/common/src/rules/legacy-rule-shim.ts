/**
 * @fileoverview Bidirectional compatibility shim between legacy single-pass RuleHandlers
 * and the new self-contained RuleDefinition contract (ARC-06).
 *
 * Preserves single-pass streaming dispatch and exact diagnostic parity while
 * all 48 built-in rules migrate incrementally in Epic 6.
 */
import {
  defineCapability,
  requireCapability,
  type CapabilityRequirement,
  type CapabilityToken,
} from '../capabilities/capability-token.js';
import {
  SOURCE_TEXT_CAPABILITY,
  STYLE_AST_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
} from '../capabilities/core-capabilities.js';
import type {
  AnalysisKind,
  DiagnosticCategory,
  DiagnosticSeverity,
} from '../diagnostics/diagnostic.js';
import { diagnosticToRuleFailure } from '../diagnostics/legacy-mappers.js';
import type { RuleContext } from '../models/rule-context.js';
import type {
  RuleAstRequirements,
  RuleMetadata,
} from '../models/rule-metadata.js';
import type { RuleFailure } from '../models/rule-result.js';
import {
  defineRule,
  type RuleCreationContext,
  type RuleDefinition,
  type RuleRequirements,
} from './rule-definition.js';
import { runRuleDefinitionOnNodes } from './rule-runner.js';

/**
 * Transition-only capability carrying legacy RuleContext into wrapped legacy rules.
 * Removed in ARC-30 once all 48 rules migrate to native capabilities.
 */
export const LEGACY_RULE_CONTEXT_CAPABILITY: CapabilityToken<RuleContext> =
  defineCapability<RuleContext>(
    'legacy.rule-context',
    '1.0.0',
    'Compatibility bridge supplying legacy RuleContext to wrapped rules during Epics 1-6.'
  );

/**
 * Structural contract matching legacy packages/engine RuleHandler<TNode>
 * without introducing an upward dependency from core to engine.
 */
export interface LegacyRuleHandlerShape<TNode = unknown> {
  readonly name: string;
  readonly streamType: string;
  handle(
    node: TNode,
    context: RuleContext
  ): RuleFailure | RuleFailure[] | null;
  readonly meta?: Partial<RuleMetadata>;
}

export interface WrapLegacyRuleOptions {
  readonly defaultSeverity?: DiagnosticSeverity;
  readonly tags?: readonly string[];
  readonly presets?: readonly string[];
  readonly recommendation?: string;
  readonly codeExample?: string;
  readonly frameworkId?: string;
}

const KNOWN_CATEGORIES: ReadonlySet<string> = new Set<DiagnosticCategory>([
  'correctness',
  'reactivity',
  'performance',
  'template',
  'security',
  'ssr',
  'modernization',
  'accessibility',
  'architecture',
  'testing',
  'best-practice',
  'code-smell',
]);

function normalizeCategory(raw?: string): DiagnosticCategory {
  if (raw && KNOWN_CATEGORIES.has(raw)) {
    return raw as DiagnosticCategory;
  }
  return 'best-practice';
}

function inferAnalysisKind(
  streamType: string,
  requires?: RuleAstRequirements
): AnalysisKind {
  if (requires?.typeChecker) return 'type-aware';
  if (requires?.projectContext) return 'project';
  if (requires?.cssAst) return 'style';
  if (requires?.htmlAst || streamType.startsWith('Template')) return 'template';
  return 'syntax';
}

function mapLegacyRequirements(
  streamType: string,
  meta?: Partial<RuleMetadata>,
  frameworkId?: string
): RuleRequirements {
  const requires = meta?.requires;
  const capabilities: CapabilityRequirement<unknown>[] = [
    requireCapability(SOURCE_TEXT_CAPABILITY),
    requireCapability(LEGACY_RULE_CONTEXT_CAPABILITY),
  ];

  if (requires?.tsAst || requires?.specAst || requires?.typeChecker) {
    capabilities.push(requireCapability(TYPESCRIPT_AST_CAPABILITY));
  }
  if (requires?.cssAst) {
    capabilities.push(requireCapability(STYLE_AST_CAPABILITY));
  }

  return {
    capabilities,
    streamTypes: [streamType],
    ...(meta?.filePatterns ? { filePatterns: meta.filePatterns } : {}),
    ...(meta?.minAngularVersion
      ? {
          framework: {
            id: frameworkId ?? 'angular',
            minVersion: meta.minAngularVersion,
          },
        }
      : {}),
  };
}

/**
 * Wraps a legacy single-pass RuleHandler as a core RuleDefinition while
 * preserving its exact streamType, options forwarding, and diagnostic fields.
 */
export function wrapLegacyRule<TNode = unknown>(
  handler: LegacyRuleHandlerShape<TNode>,
  options: WrapLegacyRuleOptions = {}
): RuleDefinition<Readonly<Record<string, unknown>>, TNode> {
  const category = normalizeCategory(handler.meta?.category);
  const analysisKind = inferAnalysisKind(
    handler.streamType,
    handler.meta?.requires
  );

  return defineRule<Readonly<Record<string, unknown>>, TNode>({
    id: handler.name,
    meta: {
      id: handler.name,
      description: handler.meta?.description ?? '',
      category,
      defaultSeverity: options.defaultSeverity ?? 'warn',
      tags: options.tags ?? [category],
      ...(options.presets ? { presets: options.presets } : {}),
      analysisKind,
      ...(options.recommendation !== undefined
        ? { recommendation: options.recommendation }
        : {}),
      ...(options.codeExample !== undefined
        ? { codeExample: options.codeExample }
        : {}),
    },
    requirements: mapLegacyRequirements(
      handler.streamType,
      handler.meta,
      options.frameworkId
    ),
    create(context: RuleCreationContext<Readonly<Record<string, unknown>>>) {
      const baseLegacyCtx = context.capabilities.require(
        LEGACY_RULE_CONTEXT_CAPABILITY
      );
      const effectiveLegacyCtx: RuleContext =
        Object.keys(context.options).length > 0
          ? {
              ...baseLegacyCtx,
              options: { ...baseLegacyCtx.options, ...context.options },
            }
          : baseLegacyCtx;

      return {
        streamType: handler.streamType,
        onNode(node: TNode): void {
          const emitted = handler.handle(node, effectiveLegacyCtx);
          if (!emitted) return;
          const failures = Array.isArray(emitted) ? emitted : [emitted];
          for (const failure of failures) {
            context.report({
              message: failure.message,
              location: {
                file: failure.filePath,
                line: failure.line,
                column: failure.column,
              },
              severity: failure.severity === 'error' ? 'error' : 'warn',
              ...(failure.fix !== undefined ? { suggestion: failure.fix } : {}),
              ...(failure.codeExample !== undefined
                ? { codeExample: failure.codeExample }
                : {}),
            });
          }
        },
      };
    },
  });
}

/**
 * Adapts a native RuleDefinition into a LegacyRuleHandlerShape so it can run
 * inside the existing single-pass executor during the transition period.
 */
export function adaptRuleDefinitionToLegacyHandler<TOptions, TNode>(
  definition: RuleDefinition<TOptions, TNode>,
  buildArtifacts?: (context: RuleContext) => ReadonlyMap<string, unknown>
): LegacyRuleHandlerShape<TNode> {
  const streamType = definition.requirements.streamTypes?.[0] ?? 'AngularClass';

  return {
    name: definition.id,
    streamType,
    handle(node: TNode, legacyContext: RuleContext): RuleFailure[] | null {
      const artifacts =
        buildArtifacts?.(legacyContext) ??
        new Map<string, unknown>([
          [
            SOURCE_TEXT_CAPABILITY.id,
            {
              filePath: legacyContext.filePath,
              content: legacyContext.fileContent,
              locator: legacyContext.locator,
            },
          ],
          [LEGACY_RULE_CONTEXT_CAPABILITY.id, legacyContext],
        ]);

      const rawOptions = legacyContext.options;
      const options = definition.validateOptions
        ? definition.validateOptions(rawOptions)
        : ((rawOptions ?? definition.defaultOptions ?? {}) as TOptions);

      const diagnostics = runRuleDefinitionOnNodes(definition, {
        filePath: legacyContext.filePath,
        options,
        artifacts,
        nodes: [node],
      });

      if (diagnostics.length === 0) return null;
      return diagnostics.map(diagnosticToRuleFailure);
    },
  };
}
