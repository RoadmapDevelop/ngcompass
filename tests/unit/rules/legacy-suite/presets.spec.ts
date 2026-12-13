import { describe, expect, it } from 'vitest';
import { allPreset } from '../../../../src/rules/presets/all.js';
import { builtinPresets } from '../../../../src/rules/presets/index.js';
import { performancePreset } from '../../../../src/rules/presets/performance.js';
import { reactivityPreset } from '../../../../src/rules/presets/reactivity.js';
import { recommendedPreset } from '../../../../src/rules/presets/recommended.js';
import { securityPreset } from '../../../../src/rules/presets/security.js';
import { ssrPreset } from '../../../../src/rules/presets/ssr.js';
import { strictPreset } from '../../../../src/rules/presets/strict.js';
import { zonelessPreset } from '../../../../src/rules/presets/zoneless.js';
import { createBuiltinRuleRegistry } from '../../../../src/rules/catalog.js';

describe('builtin presets', () => {
  it('only references registered builtin rules', () => {
    const registry = createBuiltinRuleRegistry();
    const registeredRules = new Set(registry.getRuleNames());
    const unknownRules: string[] = [];

    for (const [presetName, preset] of builtinPresets) {
      for (const ruleName of Object.keys(preset.rules)) {
        if (!registeredRules.has(ruleName)) {
          unknownRules.push(`${presetName}:${ruleName}`);
        }
      }
    }

    expect(unknownRules).toEqual([]);
  });

  it('keeps the all preset in sync with registered builtin rules', () => {
    const registry = createBuiltinRuleRegistry();
    const allPresetRules = new Set(Object.keys(allPreset.rules));
    const missingFromAll = registry
      .getRuleNames()
      .filter((ruleName) => !allPresetRules.has(ruleName));

    expect(missingFromAll).toEqual([]);
    expect(Object.keys(allPreset.rules)).toHaveLength(47);
  });

  it('keeps migration preferences out of strict', () => {
    expect(strictPreset.rules).not.toHaveProperty(
      'prefer-inject-over-constructor-di'
    );
  });

  it('derives exact recommended, strict, zoneless, performance, reactivity, security, and ssr presets from RuleDefinition metadata', () => {
    expect(recommendedPreset.rules).toEqual({
      'component-no-manual-detect-changes': 'error',
      'rxjs-no-nested-subscribe': 'error',
      'signal-no-side-effects-in-computed': 'error',
      'signal-effect-must-be-destroy-scoped': 'error',
      'rxjs-no-subscribe-in-component': 'error',
      'rxjs-require-takeUntilDestroyed': 'error',
      'prefer-on-push-component-change-detection': 'error',
      'template-no-call-expression': 'error',
      'template-trackby-required': 'error',
      'template-no-object-literal-binding': 'warn',
      'template-no-array-literal-binding': 'warn',
      'template-no-async-pipe-duplication': 'warn',
      'no-bypass-sanitization': 'error',
      'template-no-unsafe-bindings': 'error',
      'spec-no-focused-test': 'error',
    });

    expect(strictPreset.rules).toEqual({
      'component-no-manual-detect-changes': 'error',
      'rxjs-no-nested-subscribe': 'error',
      'signal-no-side-effects-in-computed': 'error',
      'signal-effect-must-be-destroy-scoped': 'error',
      'no-ngzone': 'error',
      'prefer-on-push-component-change-detection': 'error',
      'rxjs-no-subscribe-in-component': 'error',
      'rxjs-require-takeUntilDestroyed': 'error',
      'rxjs-avoid-subject-as-event-bus': 'error',
      'rxjs-prefer-toSignal-for-template-state': 'error',
      'toSignal-require-initialValue': 'error',
      'signal-prefer-computed-over-sync-effect': 'error',
      'signal-avoid-untracked-overuse': 'error',
      'signal-prefer-input-signal': 'error',
      'signal-prefer-output-function': 'error',
      'signal-prefer-model': 'error',
      'template-no-call-expression': 'error',
      'template-trackby-required': 'error',
      'template-no-object-literal-binding': 'error',
      'template-no-array-literal-binding': 'error',
      'template-no-async-pipe-duplication': 'error',
      'template-prefer-control-flow': 'error',
      'template-no-async-pipe': 'error',
      'no-bypass-sanitization': 'error',
      'template-no-unsafe-bindings': 'error',
      'no-document-access': 'error',
      'prefer-after-render-over-after-view-init': 'error',
      'spec-no-focused-test': 'error',
    });

    expect(performancePreset.rules).toEqual({
      'prefer-on-push-component-change-detection': 'error',
      'component-no-manual-detect-changes': 'error',
      'template-no-call-expression': 'error',
      'template-trackby-required': 'error',
      'template-no-object-literal-binding': 'warn',
      'template-no-array-literal-binding': 'warn',
      'template-no-async-pipe-duplication': 'warn',
      'rxjs-prefer-toSignal-for-template-state': 'warn',
    });

    expect(reactivityPreset.rules).toEqual({
      'rxjs-no-nested-subscribe': 'error',
      'rxjs-no-subscribe-in-component': 'error',
      'rxjs-require-takeUntilDestroyed': 'error',
      'rxjs-avoid-subject-as-event-bus': 'warn',
      'rxjs-prefer-toSignal-for-template-state': 'warn',
      'toSignal-require-initialValue': 'warn',
      'signal-no-side-effects-in-computed': 'error',
      'signal-effect-must-be-destroy-scoped': 'error',
      'signal-prefer-computed-over-sync-effect': 'warn',
      'signal-avoid-untracked-overuse': 'warn',
      'signal-prefer-input-signal': 'warn',
      'signal-prefer-output-function': 'warn',
      'signal-prefer-model': 'warn',
    });

    expect(securityPreset.rules).toEqual({
      'no-bypass-sanitization': 'error',
      'template-no-unsafe-bindings': 'error',
    });

    expect(ssrPreset.rules).toEqual({
      'no-document-access': 'warn',
      'prefer-after-render-over-after-view-init': 'warn',
    });

    expect(zonelessPreset.rules).toEqual({
      'no-ngzone': 'error',
      'template-no-async-pipe': 'error',
      'prefer-on-push-component-change-detection': 'error',
      'signal-prefer-input-signal': 'error',
      'signal-prefer-output-function': 'error',
      'rxjs-no-subscribe-in-component': 'error',
      'no-changedetectorref': 'error',
      'no-content-decorator': 'error',
      'no-detectchanges-testing': 'error',
      'no-directive-accessor': 'error',
      'no-ngaftercontentchecked': 'error',
      'no-ngaftercontentinit': 'error',
      'no-ngafterviewchecked': 'error',
      'no-ngafterviewinit': 'error',
      'no-ngdocheck': 'error',
      'no-ngonchanges': 'error',
      'no-ngondestroy': 'error',
      'no-ngoninit': 'error',
      'no-ngzone-testing': 'error',
      'no-providezonechangedetection': 'error',
      'no-view-decorator': 'error',
      'no-zonejs-import': 'error',
      'no-zonejs-testing-functions': 'error',
    });
  });
});
