import { describe, expect, it } from 'vitest';
import {
  builtinRules,
  CODE_EXAMPLES,
  RECOMMENDATIONS,
} from '../src/catalog.js';
import { createBuiltinRuleRegistry } from '../src/registry/register-all.js';

function registeredRuleNames(): ReadonlySet<string> {
  return new Set(createBuiltinRuleRegistry().getRuleNames());
}

describe('rule guidance maps', () => {
  it('embeds a recommendation in every built-in RuleDefinition', () => {
    expect(builtinRules.length).toBe(47);
    for (const rule of builtinRules) {
      expect(rule.meta.recommendation).toBeTruthy();
      expect(RECOMMENDATIONS[rule.id]).toBe(rule.meta.recommendation);
    }
  });

  it('keys every recommendation by a registered rule name', () => {
    const registered = registeredRuleNames();

    const unknown = Object.keys(RECOMMENDATIONS).filter(
      (ruleName) => !registered.has(ruleName)
    );

    expect(unknown).toEqual([]);
  });

  it('keys every code example by a registered rule name', () => {
    const registered = registeredRuleNames();

    const unknown = Object.keys(CODE_EXAMPLES).filter(
      (ruleName) => !registered.has(ruleName)
    );

    expect(unknown).toEqual([]);
  });
});
