/** @fileoverview Native single-pass executor for core RuleDefinition instances. */
import {
  getComponentCacheStats,
  resetComponentCacheStats,
  toAngularClassStream,
  toAnyAngularClassStream,
  toCallExpressionStream,
  toDecoratedPropertyStream,
  toImportDeclarationStream,
  toNewExpressionStream,
  walkProgram,
} from '../../languages/index.js';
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
  type TypeScriptAstArtifact,
} from '../../core/index.js';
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
  TYPE_CHECKER_CAPABILITY_ID,
  buildArtifactsFromRuleContext,
  buildTemplateArtifacts,
  createEmptyPerformanceReport,
  recordRuleExecutionError,
} from './context-artifacts.js';
import {
  completeActiveVisitors,
  dispatchTemplatesIfNeeded,
  dispatchTsNodeEntries,
  type ActiveVisitor,
  type DispatchTelemetry,
  type NativeVisitorEntry,
} from './definition-dispatch.js';
import { STREAM_TO_NODE_TYPE } from './visitor-registry.js';

const TEMPLATE_STREAMS: ReadonlySet<string> = new Set([
  'TemplateExpression',
  'TemplateAttribute',
  'TemplateBlock',
  'Template',
]);

const asStreamFilter = <T, R extends ReturnType<StreamFilter>>(
  fn: (node: T) => R
): StreamFilter => (node) => fn(node as T);

const TS_STREAM_FILTERS: Readonly<Partial<Record<StreamType, StreamFilter>>> = {
  AngularClass: asStreamFilter(toAngularClassStream),
  AnyAngularClass: asStreamFilter(toAnyAngularClassStream),
  DecoratedProperty: asStreamFilter(toDecoratedPropertyStream),
  CallExpression: asStreamFilter(toCallExpressionStream),
  NewExpression: asStreamFilter(toNewExpressionStream),
  ImportDeclaration: asStreamFilter(toImportDeclarationStream),
};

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

interface DefinitionTarget {
  readonly filePath: string;
  readonly artifacts: ReadonlyMap<string, unknown>;
}

interface ActiveRunState {
  readonly activeVisitors: ActiveVisitor[];
  readonly tsVisitorMap: Map<string, NativeVisitorEntry[]>;
  readonly tplStreams: Record<string, ActiveVisitor[]>;
  readonly timings: Map<string, RuleTiming>;
}

function instantiateVisitor(
  definition: RuleDefinition<unknown, unknown>,
  target: DefinitionTarget,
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
    filePath: target.filePath,
    capabilities: createCapabilityReader(target.artifacts),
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

function registerVisitorStreams(
  active: ActiveVisitor,
  state: ActiveRunState
): void {
  const stream = active.streamType;
  if (!stream) return;
  if (stream in state.tplStreams) {
    state.tplStreams[stream]!.push(active);
    return;
  }
  if (!(stream in STREAM_TO_NODE_TYPE)) return;
  const key = stream as StreamType;
  const nodeType = STREAM_TO_NODE_TYPE[key];
  const filter = TS_STREAM_FILTERS[key];
  if (!nodeType || !filter || nodeType.startsWith('__')) return;
  const list = state.tsVisitorMap.get(nodeType) ?? [];
  list.push({ active, filter });
  state.tsVisitorMap.set(nodeType, list);
}

function initializeActiveRun(
  definitions: readonly RuleDefinition<unknown, unknown>[],
  target: DefinitionTarget,
  options?: RunSinglePassDefinitionsOptions & {
    readonly templateFilePath?: string;
    readonly templateArtifacts?: ReadonlyMap<string, unknown>;
  }
): ActiveRunState {
  const state: ActiveRunState = {
    activeVisitors: [],
    tsVisitorMap: new Map(),
    tplStreams: { TemplateExpression: [], TemplateAttribute: [], TemplateBlock: [], Template: [] },
    timings: new Map(),
  };
  const rawOptions = options?.ruleOptions ?? {};

  for (const def of definitions) {
    state.timings.set(def.id, { ruleName: def.id, totalMs: 0, invocations: 0 });
    const declared = def.requirements.streamTypes?.[0];
    const isTpl = declared !== undefined && TEMPLATE_STREAMS.has(declared);
    const ruleTarget: DefinitionTarget = isTpl
      ? { filePath: options?.templateFilePath ?? target.filePath, artifacts: options?.templateArtifacts ?? target.artifacts }
      : target;
    try {
      const active = instantiateVisitor(def, ruleTarget, rawOptions);
      state.activeVisitors.push(active);
      active.visitor.onFile?.();
      registerVisitorStreams(active, state);
    } catch (error) {
      recordRuleExecutionError(options?.errorCollector, { ruleId: def.id, error, stage: '' });
    }
  }
  return state;
}

function finalizeDefinitionsOutput(params: {
  readonly definitions: readonly RuleDefinition<unknown, unknown>[];
  readonly state: ActiveRunState;
  readonly artifacts: ReadonlyMap<string, unknown>;
  readonly nodesVisited: number;
  readonly traversalMs: number;
}): SinglePassDefinitionsOutput {
  const byRuleId = new Map<string, Diagnostic[]>();
  const allDiagnostics: Diagnostic[] = [];
  for (const active of params.state.activeVisitors) {
    byRuleId.set(active.definition.id, active.diagnostics);
    allDiagnostics.push(...active.diagnostics);
  }
  const budget = params.artifacts.has(TYPE_CHECKER_CAPABILITY_ID)
    ? BUDGET_MS_PER_FILE_WITH_TYPES
    : BUDGET_MS_PER_FILE_WITHOUT_TYPES;
  const budgetViolations =
    params.traversalMs > budget
      ? [`Total traversal time ${params.traversalMs.toFixed(2)}ms exceeds budget ${budget}ms`]
      : [];

  return {
    diagnostics: allDiagnostics,
    results: params.definitions.map((def) => ({
      ruleName: def.id,
      failures: (byRuleId.get(def.id) ?? []).map(diagnosticToRuleFailure),
    })),
    performance: {
      traversalMs: params.traversalMs,
      nodesVisited: params.nodesVisited,
      ruleTimings: Array.from(params.state.timings.values()),
      cacheStats: getComponentCacheStats(),
      budgetViolations,
      hasBudgetViolations: budgetViolations.length > 0,
    },
  };
}

function walkTypeScriptAst(
  artifacts: ReadonlyMap<string, unknown>,
  tsVisitorMap: ReadonlyMap<string, NativeVisitorEntry[]>,
  telemetry: DispatchTelemetry
): number {
  let nodesVisited = 0;
  const tsAst = artifacts.get(TYPESCRIPT_AST_CAPABILITY.id) as
    | TypeScriptAstArtifact
    | undefined;
  if (!tsAst?.program || tsVisitorMap.size === 0) return 0;

  walkProgram(tsAst.program, (node) => {
    if (!node?.type) return;
    nodesVisited++;
    const entries = tsVisitorMap.get(node.type);
    if (entries) dispatchTsNodeEntries(node as TraversedNode, entries, telemetry);
  });
  return nodesVisited;
}

export function executeDefinitionsOnArtifacts(
  definitions: readonly RuleDefinition<unknown, unknown>[],
  target: DefinitionTarget,
  options?: RunSinglePassDefinitionsOptions & {
    readonly templateFilePath?: string;
    readonly templateArtifacts?: ReadonlyMap<string, unknown>;
  }
): SinglePassDefinitionsOutput {
  const startTime = performance.now();
  const state = initializeActiveRun(definitions, target, options);
  const telemetry: DispatchTelemetry = {
    timings: state.timings,
    collectTimings: options?.collectRuleTimings ?? isDebugEnabled(),
    errorCollector: options?.errorCollector,
  };

  resetComponentCacheStats();
  const nodesVisited = walkTypeScriptAst(target.artifacts, state.tsVisitorMap, telemetry);
  dispatchTemplatesIfNeeded(target.artifacts, state.tplStreams, telemetry);
  completeActiveVisitors(state.activeVisitors, options?.errorCollector);

  return finalizeDefinitionsOutput({
    definitions,
    state,
    artifacts: target.artifacts,
    nodesVisited,
    traversalMs: performance.now() - startTime,
  });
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
  return executeDefinitionsOnArtifacts(
    definitions,
    { filePath: context.filePath, artifacts: baseArtifacts },
    {
      ...options,
      ruleOptions: options?.ruleOptions ?? context.options,
      templateFilePath: context.templateFilePath,
      templateArtifacts: buildTemplateArtifacts(baseArtifacts, context),
    }
  );
}
