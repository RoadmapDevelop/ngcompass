import type {
  RulesConfig,
  RuleConfig,
  RuleConfigFull,
} from '../../core/index.js';
import { normalizeRuleConfig } from './normalize.js';

export function mergeRuleConfig(
  base: RuleConfig,
  override: RuleConfig
): RuleConfigFull {
  const baseNormalized = normalizeRuleConfig(base);
  const overrideNormalized = normalizeRuleConfig(override);

  return {
    severity: overrideNormalized.severity,
    options: {
      ...baseNormalized.options,
      ...overrideNormalized.options,
    },
  };
}

function mergeConfigEntries(
  target: Map<string, RuleConfigFull>,
  config: RulesConfig
): void {
  for (const [ruleName, ruleConfig] of Object.entries(config)) {
    const existing = target.get(ruleName);
    target.set(
      ruleName,
      existing
        ? mergeRuleConfig(existing, ruleConfig)
        : normalizeRuleConfig(ruleConfig)
    );
  }
}

export function mergeRulesConfigs(
  configs: ReadonlyArray<RulesConfig>
): ReadonlyMap<string, RuleConfigFull> {
  const merged = new Map<string, RuleConfigFull>();
  for (const config of configs) {
    mergeConfigEntries(merged, config);
  }
  return merged;
}

export function applyOverrides(
  base: ReadonlyMap<string, RuleConfigFull>,
  overrides: RulesConfig
): ReadonlyMap<string, RuleConfigFull> {
  const result = new Map(base);
  mergeConfigEntries(result, overrides);
  return result;
}
