/**
 * @fileoverview Pure single-pass execution helper for core RuleDefinition instances.
 */
import type { Diagnostic, DiagnosticSeverity } from '../diagnostics/diagnostic.js';
import { computeDiagnosticFingerprint } from '../diagnostics/fingerprint.js';
import {
  createCapabilityReader,
  type DiagnosticReportInput,
  type RuleDefinition,
} from './rule-definition.js';

export interface RunRuleDefinitionParams<TOptions, TNode> {
  readonly filePath: string;
  readonly severity?: DiagnosticSeverity;
  readonly options?: TOptions;
  readonly artifacts: ReadonlyMap<string, unknown>;
  readonly nodes: readonly TNode[];
}

function resolveOptionalDiagnosticFields(
  definition: RuleDefinition<unknown, unknown>,
  input: DiagnosticReportInput
): Partial<Pick<Diagnostic, 'suggestion' | 'fix' | 'migration'>> {
  const suggestion = input.suggestion ?? definition.meta.recommendation;
  const migration = input.migration ?? definition.meta.migration;
  return {
    ...(suggestion !== undefined ? { suggestion } : {}),
    ...(input.fix !== undefined ? { fix: input.fix } : {}),
    ...(migration !== undefined ? { migration } : {}),
  };
}

/**
 * Normalizes a rule's report() call into a complete, deterministic Diagnostic.
 */
export function buildDiagnosticFromReport(
  definition: RuleDefinition<unknown, unknown>,
  severity: DiagnosticSeverity,
  input: DiagnosticReportInput
): Diagnostic {
  const finalSeverity = input.severity ?? severity;
  const fingerprint = computeDiagnosticFingerprint({
    ruleId: definition.id,
    severity: finalSeverity,
    file: input.location.file,
    line: input.location.line,
    column: input.location.column,
    message: input.message,
  });
  const codeExample = input.codeExample ?? definition.meta.codeExample;

  return {
    fingerprint,
    ruleId: definition.id,
    severity: finalSeverity,
    category: definition.meta.category,
    tags: definition.meta.tags,
    confidence: input.confidence ?? definition.meta.confidence ?? 'high',
    analysisKind: definition.meta.analysisKind,
    message: input.message,
    location: input.location,
    relatedLocations: input.relatedLocations ?? [],
    ...resolveOptionalDiagnosticFields(definition, input),
    provenance: {
      engine: 'ngcompass',
      ...(codeExample !== undefined ? { codeExample } : {}),
    },
  };
}

/**
 * Executes a RuleDefinition against a pre-filtered single-pass node list and
 * returns normalized core Diagnostics.
 */
export function runRuleDefinitionOnNodes<TOptions, TNode>(
  definition: RuleDefinition<TOptions, TNode>,
  params: RunRuleDefinitionParams<TOptions, TNode>
): readonly Diagnostic[] {
  const severity = params.severity ?? definition.meta.defaultSeverity;
  const resolvedOptions =
    params.options !== undefined
      ? params.options
      : definition.defaultOptions !== undefined
        ? definition.defaultOptions
        : ({} as TOptions);

  const diagnostics: Diagnostic[] = [];
  const visitor = definition.create({
    ruleId: definition.id,
    severity,
    options: resolvedOptions,
    filePath: params.filePath,
    capabilities: createCapabilityReader(params.artifacts),
    report(input: DiagnosticReportInput): void {
      diagnostics.push(
        buildDiagnosticFromReport(
          definition as RuleDefinition<unknown, unknown>,
          severity,
          input
        )
      );
    },
  });

  visitor.onFile?.();
  if (visitor.onNode) {
    for (const node of params.nodes) {
      visitor.onNode(node);
    }
  }
  visitor.onComplete?.();

  return diagnostics;
}
