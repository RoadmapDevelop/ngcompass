/**
 * @fileoverview Bridges a RuleDefinitionLookup (such as a rule registry) into single-pass
 * rule execution inside @ngcompass/engine while keeping rule packages decoupled from the engine (ARC-30).
 */
import {
  debug,
  type RuleContext,
  type RuleDefinition,
  type RuleResult,
} from '../../core/index.js';
import type { PerformanceReport, RuleHandler } from '../models/index.js';
import { runSinglePassDefinitions } from './definition-executor.js';
import { runSinglePassAnalysis } from './single-pass-engine.js';

export interface RuleDefinitionLookup {
  has(name: string): boolean;
  getDefinition(name: string): RuleDefinition<unknown, unknown> | undefined;
  get?(name: string): unknown;
}

export interface RuleExecutionAdapter<
  TLookup extends RuleDefinitionLookup = RuleDefinitionLookup,
> {
  readonly registry: TLookup;
  isRegisteredRule(ruleName: string): boolean;
  executeBatchedRules(
    ruleNames: ReadonlyArray<string>,
    context: RuleContext
  ): ReadonlyArray<RuleResult>;
}

function isRuleHandler(value: unknown): value is RuleHandler<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { handle?: unknown }).handle === 'function' &&
    typeof (value as { name?: unknown }).name === 'string' &&
    typeof (value as { streamType?: unknown }).streamType === 'string'
  );
}

function logSinglePassPerformance(performance: PerformanceReport): void {
  debug(
    'engine',
    `Single-pass complete: ${performance.traversalMs.toFixed(2)}ms, ${performance.nodesVisited} nodes`
  );

  const cacheTotal =
    performance.cacheStats.hits + performance.cacheStats.misses;
  if (cacheTotal > 0) {
    const hitRate = (performance.cacheStats.hits / cacheTotal) * 100;
    debug(
      'engine',
      `Component metadata cache hit rate: ${hitRate.toFixed(1)}%`
    );
  }

  if (performance.budgetViolations.length > 0) {
    debug(
      'engine',
      `Performance budget violations: ${performance.budgetViolations.join('; ')}`
    );
  }
}

interface PartitionedRules {
  readonly definitions: RuleDefinition<unknown, unknown>[];
  readonly legacyHandlers: RuleHandler<unknown>[];
}

function partitionRegisteredRules(
  registry: RuleDefinitionLookup,
  ruleNames: ReadonlyArray<string>
): PartitionedRules {
  const definitions: RuleDefinition<unknown, unknown>[] = [];
  const legacyHandlers: RuleHandler<unknown>[] = [];
  for (const name of ruleNames) {
    const definition = registry.getDefinition(name);
    if (definition) {
      definitions.push(definition);
      continue;
    }
    const handler = registry.get?.(name);
    if (isRuleHandler(handler)) legacyHandlers.push(handler);
  }
  return { definitions, legacyHandlers };
}

function executePartitionedRules(
  registry: RuleDefinitionLookup,
  ruleNames: ReadonlyArray<string>,
  context: RuleContext
): ReadonlyArray<RuleResult> {
  const { definitions, legacyHandlers } = partitionRegisteredRules(
    registry,
    ruleNames
  );
  if (definitions.length === 0 && legacyHandlers.length === 0) return [];

  debug(
    'engine',
    `Executing ${definitions.length + legacyHandlers.length} rules in single pass on ${context.filePath}`
  );
  const resultsByName = new Map<string, RuleResult>();

  if (definitions.length > 0) {
    const nativeOut = runSinglePassDefinitions(definitions, context);
    logSinglePassPerformance(nativeOut.performance);
    for (const res of nativeOut.results) resultsByName.set(res.ruleName, res);
  }
  if (legacyHandlers.length > 0) {
    const legacyOut = runSinglePassAnalysis(legacyHandlers, context);
    logSinglePassPerformance(legacyOut.performance);
    for (const res of legacyOut.results) resultsByName.set(res.ruleName, res);
  }

  return ruleNames
    .map((name) => resultsByName.get(name))
    .filter((res): res is RuleResult => res !== undefined);
}

export function createRuleExecutionAdapter<
  TLookup extends RuleDefinitionLookup,
>(registry: TLookup): RuleExecutionAdapter<TLookup> {
  return {
    registry,
    isRegisteredRule: (ruleName: string): boolean => registry.has(ruleName),
    executeBatchedRules: (ruleNames, context) =>
      executePartitionedRules(registry, ruleNames, context),
  };
}
