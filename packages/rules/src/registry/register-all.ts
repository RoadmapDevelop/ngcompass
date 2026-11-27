import { registerRuleIntoRegistry } from '../execution/adapter.js';
import { RuleRegistry } from './rule-registry.js';

import { signalNoSideEffectsInComputedRule } from '../angular/correctness/signal-no-side-effects-in-computed/index.js';
import { signalEffectDestroyScopedRule } from '../angular/correctness/signal-effect-must-be-destroy-scoped/index.js';
import { rxjsNoNestedSubscribeRule } from '../shared/correctness/rxjs-no-nested-subscribe/index.js';
import { noNgZoneRule } from '../angular/correctness/no-ngzone/index.js';
import { componentNoManualDetectChangesRule } from '../angular/correctness/component-no-manual-detect-changes/index.js';
import { noChangeDetectorRefRule } from '../angular/correctness/no-changedetectorref/index.js';
import { noDirectiveAccessorRule } from '../angular/correctness/no-directive-accessor/index.js';
import { noProvideZoneChangeDetectionRule } from '../angular/correctness/no-providezonechangedetection/index.js';
import { noReactiveFormsRule } from '../angular/correctness/no-reactive-forms/index.js';
import { noZoneJsImportRule } from '../angular/correctness/no-zonejs-import/index.js';
import { noNgOnInitRule } from '../angular/correctness/no-ngoninit/index.js';
import { noNgOnChangesRule } from '../angular/correctness/no-ngonchanges/index.js';
import { noNgDoCheckRule } from '../angular/correctness/no-ngdocheck/index.js';
import { noNgAfterContentInitRule } from '../angular/correctness/no-ngaftercontentinit/index.js';
import { noNgAfterContentCheckedRule } from '../angular/correctness/no-ngaftercontentchecked/index.js';
import { noNgAfterViewInitRule } from '../angular/correctness/no-ngafterviewinit/index.js';
import { noNgAfterViewCheckedRule } from '../angular/correctness/no-ngafterviewchecked/index.js';
import { noNgOnDestroyRule } from '../angular/correctness/no-ngondestroy/index.js';
import { preferOnPushRule } from '../angular/performance/prefer-on-push-component-change-detection/index.js';
import { templateNoCallExpressionRule } from '../angular/performance/template-no-call-expression/index.js';
import { templateTrackByRequiredRule } from '../angular/performance/template-trackby-required/index.js';
import { templateNoObjectLiteralBindingRule } from '../angular/performance/template-no-object-literal-binding/index.js';
import { templateNoArrayLiteralBindingRule } from '../angular/performance/template-no-array-literal-binding/index.js';

import { noBypassSanitizationRule } from '../angular/security/no-bypass-sanitization/index.js';
import { templateNoUnsafeBindingsRule } from '../angular/security/template-no-unsafe-bindings/index.js';

import { noDocumentAccessRule } from '../angular/ssr/no-document-access/index.js';
import { preferAfterRenderOverAfterViewInitRule } from '../angular/ssr/prefer-after-render-over-after-view-init/index.js';

import { rxjsNoSubscribeInComponentRule } from '../rules/reactivity/rxjs-no-subscribe-in-component.rule.js';
import { rxjsRequireTakeUntilDestroyedRule } from '../angular/reactivity/rxjs-require-take-until-destroyed/index.js';
import { rxjsAvoidSubjectRule } from '../rules/reactivity/rxjs-avoid-subject-as-event-bus.rule.js';
import { rxjsPreferToSignalRule } from '../rules/reactivity/rxjs-prefer-to-signal-for-template-state.rule.js';
import { toSignalRequireInitialValueRule } from '../rules/reactivity/to-signal-require-initial-value.rule.js';
import { signalPreferComputedRule } from '../rules/reactivity/signal-prefer-computed-over-sync-effect.rule.js';
import { signalAvoidUntrackedRule } from '../rules/reactivity/signal-avoid-untracked-overuse.rule.js';

import { preferInjectRule } from '../rules/modern-api/prefer-inject.rule.js';
import { signalPreferInputSignalRule } from '../rules/modern-api/signal-prefer-input-signal.rule.js';
import { signalPreferOutputFunctionRule } from '../rules/modern-api/signal-prefer-output-function.rule.js';
import { signalPreferModelRule } from '../rules/modern-api/signal-prefer-model.rule.js';
import { noViewDecoratorRule } from '../rules/modern-api/no-view-decorator.rule.js';
import { noContentDecoratorRule } from '../rules/modern-api/no-content-decorator.rule.js';

import {
  templateNoAsyncPipeDuplicationRule,
  templateNoAsyncPipeRule,
  templatePreferControlFlowRule,
} from '../angular/template/index.js';

import { specNoFocusedTestRule } from '../shared/testing/spec-no-focused-test/index.js';
import {
  noDetectChangesTestingRule,
  noNgZoneTestingRule,
  noZoneJsTestingFunctionsRule,
} from '../angular/testing/index.js';

export function registerAllBuiltinRules(registry: RuleRegistry): RuleRegistry {
  const register = (
    handler: Parameters<typeof registerRuleIntoRegistry>[1],
    category: string
  ): void => {
    registerRuleIntoRegistry(registry, handler, category);
  };

  registry.registerDefinition(signalNoSideEffectsInComputedRule);
  registry.registerDefinition(signalEffectDestroyScopedRule);
  registry.registerDefinition(rxjsNoNestedSubscribeRule);
  registry.registerDefinition(noNgZoneRule);
  registry.registerDefinition(componentNoManualDetectChangesRule);
  registry.registerDefinition(noChangeDetectorRefRule);
  registry.registerDefinition(noDirectiveAccessorRule);
  registry.registerDefinition(noProvideZoneChangeDetectionRule);
  registry.registerDefinition(noReactiveFormsRule);
  registry.registerDefinition(noZoneJsImportRule);
  registry.registerDefinition(noNgOnInitRule);
  registry.registerDefinition(noNgOnChangesRule);
  registry.registerDefinition(noNgDoCheckRule);
  registry.registerDefinition(noNgAfterContentInitRule);
  registry.registerDefinition(noNgAfterContentCheckedRule);
  registry.registerDefinition(noNgAfterViewInitRule);
  registry.registerDefinition(noNgAfterViewCheckedRule);
  registry.registerDefinition(noNgOnDestroyRule);

  registry.registerDefinition(preferOnPushRule);
  registry.registerDefinition(templateNoCallExpressionRule);
  registry.registerDefinition(templateTrackByRequiredRule);
  registry.registerDefinition(templateNoObjectLiteralBindingRule);
  registry.registerDefinition(templateNoArrayLiteralBindingRule);

  registry.registerDefinition(noBypassSanitizationRule);
  registry.registerDefinition(templateNoUnsafeBindingsRule);

  registry.registerDefinition(noDocumentAccessRule);
  registry.registerDefinition(preferAfterRenderOverAfterViewInitRule);

  register(rxjsNoSubscribeInComponentRule, 'reactivity');
  registry.registerDefinition(rxjsRequireTakeUntilDestroyedRule);
  register(rxjsAvoidSubjectRule, 'reactivity');
  register(rxjsPreferToSignalRule, 'reactivity');
  register(toSignalRequireInitialValueRule, 'reactivity');
  register(signalPreferComputedRule, 'reactivity');
  register(signalAvoidUntrackedRule, 'reactivity');

  register(preferInjectRule, 'modern-api');
  register(signalPreferInputSignalRule, 'modern-api');
  register(signalPreferOutputFunctionRule, 'modern-api');
  register(signalPreferModelRule, 'modern-api');
  register(noViewDecoratorRule, 'modern-api');
  register(noContentDecoratorRule, 'modern-api');

  registry.registerDefinition(templatePreferControlFlowRule);
  registry.registerDefinition(templateNoAsyncPipeDuplicationRule);
  registry.registerDefinition(templateNoAsyncPipeRule);

  registry.registerDefinition(specNoFocusedTestRule);
  registry.registerDefinition(noDetectChangesTestingRule);
  registry.registerDefinition(noNgZoneTestingRule);
  registry.registerDefinition(noZoneJsTestingFunctionsRule);

  return registry;
}

/**
 * Creates a fresh, isolated RuleRegistry pre-populated with all built-in rules.
 */
export function createBuiltinRuleRegistry(): RuleRegistry {
  return registerAllBuiltinRules(new RuleRegistry());
}
