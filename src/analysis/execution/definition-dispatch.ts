/** @fileoverview Single-pass AST & template dispatch helpers for RuleDefinition execution. */
import { analyzeTemplate } from '../../languages/index.js';
import type {
  Diagnostic,
  InfrastructureErrorCollector,
  RuleDefinition,
  RuleVisitor,
  TemplateAst,
} from '../../core/index.js';
import type { RuleTiming, StreamFilter, TraversedNode } from '../models/index.js';
import {
  TEMPLATE_AST_CAPABILITY_ID,
  recordRuleExecutionError,
  recordRuleTiming,
} from './context-artifacts.js';

export interface ActiveVisitor {
  readonly definition: RuleDefinition<unknown, unknown>;
  readonly visitor: RuleVisitor<unknown>;
  readonly streamType: string | undefined;
  readonly diagnostics: Diagnostic[];
}

export interface NativeVisitorEntry {
  readonly active: ActiveVisitor;
  readonly filter: StreamFilter;
}

export interface DispatchTelemetry {
  readonly timings: Map<string, RuleTiming>;
  readonly collectTimings: boolean;
  readonly errorCollector?: InfrastructureErrorCollector;
}

function invokeTemplateVisitor(
  entry: ActiveVisitor,
  node: unknown,
  telemetry: DispatchTelemetry
): void {
  const start = telemetry.collectTimings ? performance.now() : 0;
  try {
    entry.visitor.onNode?.(node);
  } catch (error) {
    recordRuleExecutionError(telemetry.errorCollector, {
      ruleId: entry.definition.id,
      error,
      stage: ' on template node',
    });
  }
  if (telemetry.collectTimings) {
    recordRuleTiming(telemetry.timings, entry.definition.id, performance.now() - start);
  }
}

export function dispatchTemplateStream(
  nodes: readonly unknown[],
  visitors: readonly ActiveVisitor[],
  telemetry: DispatchTelemetry
): void {
  if (visitors.length === 0 || nodes.length === 0) return;
  for (const node of nodes) {
    for (let i = 0; i < visitors.length; i++) {
      invokeTemplateVisitor(visitors[i]!, node, telemetry);
    }
  }
}

function invokeTsVisitorEntry(
  entry: NativeVisitorEntry,
  node: TraversedNode,
  telemetry: DispatchTelemetry
): void {
  const start = telemetry.collectTimings ? performance.now() : 0;
  try {
    const streamNode = entry.filter(node);
    if (streamNode !== null) entry.active.visitor.onNode?.(streamNode);
  } catch (error) {
    recordRuleExecutionError(telemetry.errorCollector, {
      ruleId: entry.active.definition.id,
      error,
      stage: '',
    });
  }
  if (telemetry.collectTimings) {
    recordRuleTiming(
      telemetry.timings,
      entry.active.definition.id,
      performance.now() - start
    );
  }
}

export function dispatchTsNodeEntries(
  node: TraversedNode,
  entries: readonly NativeVisitorEntry[],
  telemetry: DispatchTelemetry
): void {
  for (let i = 0; i < entries.length; i++) {
    invokeTsVisitorEntry(entries[i]!, node, telemetry);
  }
}

export function dispatchTemplatesIfNeeded(
  artifacts: ReadonlyMap<string, unknown>,
  tplStreams: Record<string, ActiveVisitor[]>,
  telemetry: DispatchTelemetry
): void {
  const tplArtifact = artifacts.get(TEMPLATE_AST_CAPABILITY_ID) as
    | { readonly ast?: TemplateAst }
    | undefined;
  if (!tplArtifact?.ast || !Object.values(tplStreams).some((list) => list.length > 0)) {
    return;
  }
  const analysis = analyzeTemplate(tplArtifact.ast);
  dispatchTemplateStream(analysis.expressions, tplStreams['TemplateExpression']!, telemetry);
  dispatchTemplateStream(analysis.attributes, tplStreams['TemplateAttribute']!, telemetry);
  dispatchTemplateStream(analysis.blocks, tplStreams['TemplateBlock']!, telemetry);
  dispatchTemplateStream([analysis], tplStreams['Template']!, telemetry);
}

export function completeActiveVisitors(
  activeVisitors: readonly ActiveVisitor[],
  errorCollector: InfrastructureErrorCollector | undefined
): void {
  for (const active of activeVisitors) {
    try {
      active.visitor.onComplete?.();
    } catch (error) {
      recordRuleExecutionError(errorCollector, {
        ruleId: active.definition.id,
        error,
        stage: ' onComplete',
      });
    }
  }
}
