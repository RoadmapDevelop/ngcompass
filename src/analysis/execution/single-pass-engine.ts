import {
  type RuleContext,
  type RuleResult,
  type RuleFailure,
  InfrastructureErrorCollector,
  isDebugEnabled,
} from '../../core/index.js';
import {
  recordRuleExecutionError,
  recordRuleTiming,
} from './context-artifacts.js';
import {
  walkProgram,
  toAngularClassStream,
  toAnyAngularClassStream,
  toDecoratedPropertyStream,
  toCallExpressionStream,
  toNewExpressionStream,
  toImportDeclarationStream,
  resetComponentCacheStats,
  getComponentCacheStats,
  analyzeTemplate,
} from '../../languages/index.js';
import type {
  PerformanceReport,
  RuleHandler,
  RuleTiming,
  StreamNode,
  TraversedNode,
} from '../models/index.js';
import { buildVisitorMap } from './visitor-registry.js';
import {
  BUDGET_MS_PER_FILE_WITHOUT_TYPES,
  BUDGET_MS_PER_FILE_WITH_TYPES,
} from '../constants.js';

interface LegacyDispatchState {
  readonly context: RuleContext;
  readonly failuresByRule: Map<string, RuleFailure[]>;
  readonly ruleTimings: Map<string, RuleTiming>;
  readonly collectRuleTimings: boolean;
  readonly errorCollector?: InfrastructureErrorCollector;
}

function appendRuleFailure(
  failuresByRule: Map<string, RuleFailure[]>,
  ruleName: string,
  failure: RuleFailure | RuleFailure[]
): void {
  const existing = failuresByRule.get(ruleName) ?? [];
  if (Array.isArray(failure)) existing.push(...failure);
  else existing.push(failure);
  failuresByRule.set(ruleName, existing);
}

function invokeTemplateHandler(
  handler: RuleHandler<unknown>,
  templateNode: StreamNode,
  state: LegacyDispatchState
): void {
  const start = state.collectRuleTimings ? performance.now() : 0;
  try {
    const failure = handler.handle(templateNode, state.context);
    if (failure) appendRuleFailure(state.failuresByRule, handler.name, failure);
  } catch (error) {
    recordRuleExecutionError(state.errorCollector, {
      ruleId: handler.name,
      error,
      stage: ' on template node',
    });
  }
  if (state.collectRuleTimings) {
    recordRuleTiming(state.ruleTimings, handler.name, performance.now() - start);
  }
}

const dispatchTemplateHandlers = (
  nodes: ReadonlyArray<StreamNode>,
  handlers: ReadonlyArray<RuleHandler<unknown>>,
  state: LegacyDispatchState
): void => {
  if (handlers.length === 0) return;
  for (const templateNode of nodes) {
    for (let i = 0; i < handlers.length; i++) {
      invokeTemplateHandler(handlers[i], templateNode, state);
    }
  }
};

interface LegacyVisitorEntry {
  readonly ruleName: string;
  readonly filter: (n: TraversedNode) => StreamNode | null;
  readonly handle: (
    n: StreamNode,
    ctx: RuleContext
  ) => RuleFailure | RuleFailure[] | null | undefined;
}

function invokeLegacyVisitorEntry(
  entry: LegacyVisitorEntry,
  node: TraversedNode,
  state: LegacyDispatchState
): void {
  const start = state.collectRuleTimings ? performance.now() : 0;
  try {
    const streamNode = entry.filter(node);
    const failure =
      streamNode !== null ? entry.handle(streamNode, state.context) : undefined;
    if (failure) appendRuleFailure(state.failuresByRule, entry.ruleName, failure);
  } catch (error) {
    recordRuleExecutionError(state.errorCollector, {
      ruleId: entry.ruleName,
      error,
      stage: '',
    });
  }
  if (state.collectRuleTimings) {
    recordRuleTiming(state.ruleTimings, entry.ruleName, performance.now() - start);
  }
}

const dispatchVisitorEntries = (
  node: TraversedNode,
  visitors: ReadonlyArray<LegacyVisitorEntry>,
  state: LegacyDispatchState
): void => {
  for (let i = 0; i < visitors.length; i++) {
    invokeLegacyVisitorEntry(visitors[i], node, state);
  }
};

function runLegacyTemplateHandlers(
  rules: ReadonlyArray<RuleHandler<unknown>>,
  state: LegacyDispatchState
): void {
  const { context } = state;
  if (!context.template) return;
  const exprs = rules.filter((r) => r.streamType === 'TemplateExpression');
  const attrs = rules.filter((r) => r.streamType === 'TemplateAttribute');
  const blocks = rules.filter((r) => r.streamType === 'TemplateBlock');
  const whole = rules.filter((r) => r.streamType === 'Template');
  if (exprs.length + attrs.length + blocks.length + whole.length === 0) return;

  const templateAnalysis = analyzeTemplate(context.template);
  const templateContext =
    context.templateFilePath && context.templateFileContent && context.templateLocator
      ? {
          ...context,
          filePath: context.templateFilePath,
          fileContent: context.templateFileContent,
          locator: context.templateLocator,
        }
      : context;
  const tplState: LegacyDispatchState = { ...state, context: templateContext };

  dispatchTemplateHandlers(templateAnalysis.expressions, exprs, tplState);
  dispatchTemplateHandlers(templateAnalysis.attributes, attrs, tplState);
  dispatchTemplateHandlers(templateAnalysis.blocks, blocks, tplState);
  dispatchTemplateHandlers([templateAnalysis], whole, tplState);
}

function collectLegacyBudgetViolations(
  traversalMs: number,
  state: LegacyDispatchState
): string[] {
  const budgetViolations: string[] = [];
  const budget = state.context.typeChecker
    ? BUDGET_MS_PER_FILE_WITH_TYPES
    : BUDGET_MS_PER_FILE_WITHOUT_TYPES;
  if (traversalMs > budget) {
    budgetViolations.push(
      `Total traversal time ${traversalMs.toFixed(2)}ms exceeds budget ${budget}ms`
    );
  }
  if (!state.collectRuleTimings) return budgetViolations;

  for (const timing of state.ruleTimings.values()) {
    if (timing.invocations === 0) continue;
    const avgMs = timing.totalMs / timing.invocations;
    if (avgMs > 1) {
      budgetViolations.push(
        `Rule ${timing.ruleName} averages ${avgMs.toFixed(2)}ms per invocation (threshold: 1ms)`
      );
    }
  }
  return budgetViolations;
}

function createEmptySinglePassResult(
  rules: ReadonlyArray<RuleHandler<unknown>>
): { results: RuleResult[]; performance: PerformanceReport } {
  return {
    results: rules.map((rule) => ({ ruleName: rule.name, failures: [] })),
    performance: {
      traversalMs: 0,
      nodesVisited: 0,
      ruleTimings: [],
      cacheStats: { hits: 0, misses: 0 },
      budgetViolations: [],
      hasBudgetViolations: false,
    },
  };
}

function buildLegacyVisitorMap(rules: ReadonlyArray<RuleHandler<unknown>>) {
  return buildVisitorMap(rules, {
    AngularClass: toAngularClassStream,
    AnyAngularClass: toAnyAngularClassStream,
    DecoratedProperty: toDecoratedPropertyStream,
    CallExpression: toCallExpressionStream,
    NewExpression: toNewExpressionStream,
    ImportDeclaration: toImportDeclarationStream,
  });
}

function finalizeLegacySinglePass(params: {
  readonly rules: ReadonlyArray<RuleHandler<unknown>>;
  readonly state: LegacyDispatchState;
  readonly nodesVisited: number;
  readonly traversalMs: number;
}): { results: RuleResult[]; performance: PerformanceReport } {
  const budgetViolations = collectLegacyBudgetViolations(
    params.traversalMs,
    params.state
  );
  return {
    results: params.rules.map((rule) => ({
      ruleName: rule.name,
      failures: params.state.failuresByRule.get(rule.name) ?? [],
    })),
    performance: {
      traversalMs: params.traversalMs,
      nodesVisited: params.nodesVisited,
      ruleTimings: Array.from(params.state.ruleTimings.values()),
      cacheStats: getComponentCacheStats(),
      budgetViolations,
      hasBudgetViolations: budgetViolations.length > 0,
    },
  };
}

export function runSinglePassAnalysis(
  rules: ReadonlyArray<RuleHandler<unknown>>,
  context: RuleContext,
  options?: {
    errorCollector?: InfrastructureErrorCollector;
    collectRuleTimings?: boolean;
  }
): { results: RuleResult[]; performance: PerformanceReport } {
  if (!context.program) return createEmptySinglePassResult(rules);

  const startTime = performance.now();
  const visitorMap = buildLegacyVisitorMap(rules);
  const state: LegacyDispatchState = {
    context,
    failuresByRule: new Map(),
    ruleTimings: new Map(
      rules.map((r) => [r.name, { ruleName: r.name, totalMs: 0, invocations: 0 }])
    ),
    collectRuleTimings: options?.collectRuleTimings ?? isDebugEnabled(),
    errorCollector: options?.errorCollector,
  };

  let nodesVisited = 0;
  resetComponentCacheStats();
  walkProgram(context.program, (node) => {
    if (!node?.type) return;
    nodesVisited++;
    const visitors = visitorMap.get(node.type);
    if (visitors) dispatchVisitorEntries(node, visitors, state);
  });

  runLegacyTemplateHandlers(rules, state);
  return finalizeLegacySinglePass({
    rules,
    state,
    nodesVisited,
    traversalMs: performance.now() - startTime,
  });
}
