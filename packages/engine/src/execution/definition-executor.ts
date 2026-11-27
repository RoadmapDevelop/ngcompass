/**
 * @fileoverview Native single-pass executor for core RuleDefinition instances (ARC-26).
 *
 * Instantiates each rule's RuleVisitor once per file and dispatches OXC TypeScript
 * and Angular template AST streams in a single pass with zero legacy shims.
 */
import {
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  analyzeTemplate,
  getComponentCacheStats,
  resetComponentCacheStats,
  toAngularClassStream,
  toAnyAngularClassStream,
  toCallExpressionStream,
  toDecoratedPropertyStream,
  toImportDeclarationStream,
  toNewExpressionStream,
  walkProgram,
  type AngularTemplateAstArtifact,
} from '@ngcompass/ast';
import {
  TYPESCRIPT_AST_CAPABILITY,
  buildDiagnosticFromReport,
  createCapabilityReader,
  diagnosticToRuleFailure,
  isDebugEnabled,
  type Diagnostic,
  type DiagnosticReportInput,
  type InfrastructureErrorCollector,
  type RuleContext,
  type RuleDefinition,
  type RuleResult,
  type RuleVisitor,
  type TypeScriptAstArtifact,
} from '@ngcompass/common';
import {
  BUDGET_MS_PER_FILE_WITHOUT_TYPES,
  BUDGET_MS_PER_FILE_WITH_TYPES,
} from '../constants.js';
import type {
  PerformanceReport,
  RuleTiming,
  StreamFilter,
  StreamType,
  TraversedNode,
} from '../models/index.js';
import {
  buildArtifactsFromRuleContext,
  buildTemplateArtifacts,
  createEmptyPerformanceReport,
  recordRuleExecutionError,
  recordRuleTiming,
} from './context-artifacts.js';
import { STREAM_TO_NODE_TYPE } from './visitor-registry.js';

const TEMPLATE_STREAMS: ReadonlySet<string> = new Set([
  'TemplateExpression',
  'TemplateAttribute',
  'TemplateBlock',
  'Template',
]);

const TS_STREAM_FILTERS: Readonly<Partial<Record<StreamType, StreamFilter>>> = {
  AngularClass: toAngularClassStream as unknown as StreamFilter,
  AnyAngularClass: toAnyAngularClassStream as unknown as StreamFilter,
  DecoratedProperty: toDecoratedPropertyStream as unknown as StreamFilter,
  CallExpression: toCallExpressionStream as unknown as StreamFilter,
  NewExpression: toNewExpressionStream as unknown as StreamFilter,
  ImportDeclaration: toImportDeclarationStream as unknown as StreamFilter,
};

interface ActiveVisitor {
  readonly definition: RuleDefinition<unknown, unknown>;
  readonly visitor: RuleVisitor<unknown>;
  readonly streamType: string | undefined;
  readonly diagnostics: Diagnostic[];
}

interface NativeVisitorEntry {
  readonly active: ActiveVisitor;
  readonly filter: StreamFilter;
}

export interface RunSinglePassDefinitionsOptions {
  readonly errorCollector?: InfrastructureErrorCollector;
  readonly collectRuleTimings?: boolean;
  readonly ruleOptions?: Readonly<Record<string, unknown>>;
}

export interface SinglePassDefinitionsOutput {
  readonly diagnostics: readonly Diagnostic[];
  readonly results: RuleResult[];
  readonly performance: PerformanceReport;
}

function dispatchTemplateStream(
  nodes: readonly unknown[],
  visitors: readonly ActiveVisitor[],
  timings: Map<string, RuleTiming>,
  collectTimings: boolean,
  errorCollector?: InfrastructureErrorCollector
): void {
  if (visitors.length === 0 || nodes.length === 0) return;
  for (const node of nodes) {
    for (let i = 0; i < visitors.length; i++) {
      const entry = visitors[i]!;
      const start = collectTimings ? performance.now() : 0;
      try {
        entry.visitor.onNode?.(node);
      } catch (e) {
        recordRuleExecutionError(errorCollector, entry.definition.id, e, ' on template node');
      }
      if (collectTimings) recordRuleTiming(timings, entry.definition.id, performance.now() - start);
    }
  }
}

function instantiateVisitor(
  definition: RuleDefinition<unknown, unknown>,
  filePath: string,
  artifacts: ReadonlyMap<string, unknown>,
  rawOptions: Readonly<Record<string, unknown>>
): ActiveVisitor {
  const diagnostics: Diagnostic[] = [];
  const severity = definition.meta.defaultSeverity;
  const resolvedOptions = definition.validateOptions
    ? definition.validateOptions(rawOptions)
    : Object.keys(rawOptions).length > 0
      ? rawOptions
      : (definition.defaultOptions ?? rawOptions);

  const visitor = definition.create({
    ruleId: definition.id,
    severity,
    options: resolvedOptions,
    filePath,
    capabilities: createCapabilityReader(artifacts),
    report(input: DiagnosticReportInput): void {
      diagnostics.push(buildDiagnosticFromReport(definition, severity, input));
    },
  });

  return {
    definition,
    visitor,
    streamType: visitor.streamType ?? definition.requirements.streamTypes?.[0],
    diagnostics,
  };
}

export function executeDefinitionsOnArtifacts(
  definitions: readonly RuleDefinition<unknown, unknown>[],
  filePath: string,
  artifacts: ReadonlyMap<string, unknown>,
  options?: RunSinglePassDefinitionsOptions & {
    readonly templateFilePath?: string;
    readonly templateArtifacts?: ReadonlyMap<string, unknown>;
  }
): SinglePassDefinitionsOutput {
  const startTime = performance.now();
  const collectTimings = options?.collectRuleTimings ?? isDebugEnabled();
  const rawOptions = options?.ruleOptions ?? {};
  const timings = new Map<string, RuleTiming>();
  const activeVisitors: ActiveVisitor[] = [];
  const tsVisitorMap = new Map<string, NativeVisitorEntry[]>();
  const tplStreams: Record<string, ActiveVisitor[]> = {
    TemplateExpression: [],
    TemplateAttribute: [],
    TemplateBlock: [],
    Template: [],
  };

  for (const def of definitions) {
    timings.set(def.id, { ruleName: def.id, totalMs: 0, invocations: 0 });
    const declared = def.requirements.streamTypes?.[0];
    const isTpl = declared !== undefined && TEMPLATE_STREAMS.has(declared);
    const ruleFile = isTpl ? (options?.templateFilePath ?? filePath) : filePath;
    const ruleArts = isTpl ? (options?.templateArtifacts ?? artifacts) : artifacts;

    try {
      const active = instantiateVisitor(def, ruleFile, ruleArts, rawOptions);
      activeVisitors.push(active);
      active.visitor.onFile?.();
      const stream = active.streamType;
      if (stream && stream in tplStreams) {
        tplStreams[stream]!.push(active);
      } else if (stream && stream in STREAM_TO_NODE_TYPE) {
        const key = stream as StreamType;
        const nodeType = STREAM_TO_NODE_TYPE[key];
        const filter = TS_STREAM_FILTERS[key];
        if (nodeType && filter && !nodeType.startsWith('__')) {
          const list = tsVisitorMap.get(nodeType) ?? [];
          list.push({ active, filter });
          tsVisitorMap.set(nodeType, list);
        }
      }
    } catch (e) {
      recordRuleExecutionError(options?.errorCollector, def.id, e, '');
    }
  }

  let nodesVisited = 0;
  const tsAst = artifacts.get(TYPESCRIPT_AST_CAPABILITY.id) as TypeScriptAstArtifact | undefined;
  resetComponentCacheStats();

  if (tsAst?.program && tsVisitorMap.size > 0) {
    walkProgram(tsAst.program, (node) => {
      if (!node?.type) return;
      nodesVisited++;
      const entries = tsVisitorMap.get(node.type);
      if (!entries) return;
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]!;
        const start = collectTimings ? performance.now() : 0;
        try {
          const streamNode = entry.filter(node as unknown as TraversedNode);
          if (streamNode !== null) entry.active.visitor.onNode?.(streamNode);
        } catch (e) {
          recordRuleExecutionError(options?.errorCollector, entry.active.definition.id, e, '');
        }
        if (collectTimings) recordRuleTiming(timings, entry.active.definition.id, performance.now() - start);
      }
    });
  }

  const tplArtifact = artifacts.get(ANGULAR_TEMPLATE_AST_CAPABILITY.id) as AngularTemplateAstArtifact | undefined;
  if (tplArtifact?.ast && Object.values(tplStreams).some((list) => list.length > 0)) {
    const analysis = analyzeTemplate(tplArtifact.ast);
    dispatchTemplateStream(analysis.expressions, tplStreams['TemplateExpression']!, timings, collectTimings, options?.errorCollector);
    dispatchTemplateStream(analysis.attributes, tplStreams['TemplateAttribute']!, timings, collectTimings, options?.errorCollector);
    dispatchTemplateStream(analysis.blocks, tplStreams['TemplateBlock']!, timings, collectTimings, options?.errorCollector);
    dispatchTemplateStream([analysis], tplStreams['Template']!, timings, collectTimings, options?.errorCollector);
  }

  for (const active of activeVisitors) {
    try {
      active.visitor.onComplete?.();
    } catch (e) {
      recordRuleExecutionError(options?.errorCollector, active.definition.id, e, ' onComplete');
    }
  }

  const byRuleId = new Map<string, Diagnostic[]>();
  const allDiagnostics: Diagnostic[] = [];
  for (const active of activeVisitors) {
    byRuleId.set(active.definition.id, active.diagnostics);
    allDiagnostics.push(...active.diagnostics);
  }

  const traversalMs = performance.now() - startTime;
  const budget = artifacts.has(ANGULAR_TYPE_CHECKER_CAPABILITY.id)
    ? BUDGET_MS_PER_FILE_WITH_TYPES
    : BUDGET_MS_PER_FILE_WITHOUT_TYPES;
  const budgetViolations =
    traversalMs > budget
      ? [`Total traversal time ${traversalMs.toFixed(2)}ms exceeds budget ${budget}ms`]
      : [];

  return {
    diagnostics: allDiagnostics,
    results: definitions.map((def) => ({
      ruleName: def.id,
      failures: (byRuleId.get(def.id) ?? []).map(diagnosticToRuleFailure),
    })),
    performance: {
      traversalMs,
      nodesVisited,
      ruleTimings: Array.from(timings.values()),
      cacheStats: getComponentCacheStats(),
      budgetViolations,
      hasBudgetViolations: budgetViolations.length > 0,
    },
  };
}

export function runSinglePassDefinitions(
  definitions: readonly RuleDefinition<unknown, unknown>[],
  context: RuleContext,
  options?: RunSinglePassDefinitionsOptions
): SinglePassDefinitionsOutput {
  if (!context.program && !context.template) {
    return {
      diagnostics: [],
      results: definitions.map((def) => ({ ruleName: def.id, failures: [] })),
      performance: createEmptyPerformanceReport(),
    };
  }
  const baseArtifacts = buildArtifactsFromRuleContext(context);
  const templateArtifacts = buildTemplateArtifacts(baseArtifacts, context);
  return executeDefinitionsOnArtifacts(definitions, context.filePath, baseArtifacts, {
    ...options,
    ruleOptions: options?.ruleOptions ?? context.options,
    templateFilePath: context.templateFilePath,
    templateArtifacts,
  });
}
