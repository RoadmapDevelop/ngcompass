import {
  debug,
  type RuleContext,
  type RuleDefinition,
  type RuleResult,
} from '@ngcompass/common';
import {
  runSinglePassAnalysis,
  runSinglePassDefinitions,
  type PerformanceReport,
  type RuleHandler,
} from '@ngcompass/engine';
import type { RuleRegistry } from '../registry/rule-registry.js';
import type { RulePlugin } from '../models/index.js';

export interface RuleExecutionAdapter {
  readonly registry: RuleRegistry;
  isRegisteredRule(ruleName: string): boolean;
  executeBatchedRules(
    ruleNames: ReadonlyArray<string>,
    context: RuleContext
  ): ReadonlyArray<RuleResult>;
}

export function registerRuleIntoRegistry(
  registry: RuleRegistry,
  handler: RuleHandler<unknown>,
  category?: string
): void {
  const plugin: RulePlugin = {
    name: handler.name,
    handler,
    meta: {
      dependencyType: 'component',
      ...handler.meta,
      category: category ?? handler.meta?.category ?? 'best-practice',
      requires: handler.meta?.requires ?? {},
    },
  };

  registry.register(plugin);
  debug('engine', `Registered rule: ${handler.name}`);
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

export function createRuleExecutionAdapter(
  registry: RuleRegistry
): RuleExecutionAdapter {
  return {
    registry,
    isRegisteredRule(ruleName: string): boolean {
      return registry.has(ruleName);
    },
    executeBatchedRules(
      ruleNames: ReadonlyArray<string>,
      context: RuleContext
    ): ReadonlyArray<RuleResult> {
      const definitions: RuleDefinition<unknown, unknown>[] = [];
      const legacyHandlers: RuleHandler<unknown>[] = [];

      for (const name of ruleNames) {
        const definition = registry.getDefinition(name);
        if (definition) {
          definitions.push(definition);
          continue;
        }
        const handler = registry.get(name);
        if (handler) legacyHandlers.push(handler);
      }

      if (definitions.length === 0 && legacyHandlers.length === 0) return [];

      debug(
        'engine',
        `Executing ${definitions.length + legacyHandlers.length} rules in single pass on ${context.filePath}`
      );

      const resultsByName = new Map<string, RuleResult>();

      if (definitions.length > 0) {
        const nativeOut = runSinglePassDefinitions(definitions, context);
        logSinglePassPerformance(nativeOut.performance);
        for (const result of nativeOut.results) {
          resultsByName.set(result.ruleName, result);
        }
      }

      if (legacyHandlers.length > 0) {
        const legacyOut = runSinglePassAnalysis(legacyHandlers, context);
        logSinglePassPerformance(legacyOut.performance);
        for (const result of legacyOut.results) {
          resultsByName.set(result.ruleName, result);
        }
      }

      const ordered: RuleResult[] = [];
      for (const name of ruleNames) {
        const res = resultsByName.get(name);
        if (res) ordered.push(res);
      }
      return ordered;
    },
  };
}
