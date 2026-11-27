/**
 * @fileoverview Declarative built-in rule catalog and metadata-derived guidance maps.
 */
import type { RuleDefinition } from '@ngcompass/common';
import { RuleRegistry } from './registry/rule-registry.js';
import {
  angularCorrectnessRules,
  angularModernizationRules,
  angularPerformanceRules,
  angularReactivityRules,
  angularRules,
  angularSecurityRules,
  angularSsrRules,
  angularTemplateRules,
  angularTestingRules,
} from './angular/index.js';
import {
  rxjsNoNestedSubscribeRule,
  sharedRules,
  specNoFocusedTestRule,
} from './shared/index.js';

export { sharedRules, angularRules };

/**
 * All 47 built-in rules in canonical catalog order.
 */
export const builtinRules: readonly RuleDefinition<unknown, unknown>[] =
  Object.freeze([
    ...angularCorrectnessRules.slice(0, 2),
    rxjsNoNestedSubscribeRule as unknown as RuleDefinition<unknown, unknown>,
    ...angularCorrectnessRules.slice(2),
    ...angularPerformanceRules,
    ...angularSecurityRules,
    ...angularSsrRules,
    ...angularReactivityRules,
    ...angularModernizationRules,
    ...angularTemplateRules,
    specNoFocusedTestRule as unknown as RuleDefinition<unknown, unknown>,
    ...angularTestingRules,
  ]);

function buildRecommendationsMap(
  rules: readonly RuleDefinition<unknown, unknown>[]
): Readonly<Record<string, string>> {
  const entries: Record<string, string> = {};
  for (const rule of rules) {
    if (rule.meta.recommendation) {
      entries[rule.id] = rule.meta.recommendation;
    }
  }
  return Object.freeze(entries);
}

function buildCodeExamplesMap(
  rules: readonly RuleDefinition<unknown, unknown>[]
): Readonly<Record<string, string>> {
  const entries: Record<string, string> = {};
  for (const rule of rules) {
    if (rule.meta.codeExample) {
      entries[rule.id] = rule.meta.codeExample;
    }
  }
  return Object.freeze(entries);
}

export const RECOMMENDATIONS: Readonly<Record<string, string>> =
  buildRecommendationsMap(builtinRules);

export const CODE_EXAMPLES: Readonly<Record<string, string>> =
  buildCodeExamplesMap(builtinRules);

export function registerAllBuiltinRules(registry: RuleRegistry): RuleRegistry {
  for (const definition of builtinRules) {
    registry.registerDefinition(definition);
  }
  return registry;
}

/**
 * Creates a fresh, isolated RuleRegistry pre-populated with all built-in rules.
 */
export function createBuiltinRuleRegistry(): RuleRegistry {
  return registerAllBuiltinRules(new RuleRegistry());
}
