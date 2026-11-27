import { registerRuleIntoRegistry } from '../execution/adapter.js';
import { RuleRegistry } from './rule-registry.js';

import { signalNoSideEffectsInComputedRule } from '../rules/correctness/signal-no-side-effects-in-computed.rule.js';
import { signalEffectDestroyScopedRule } from '../angular/correctness/signal-effect-must-be-destroy-scoped/index.js';
import { rxjsNoNestedSubscribeRule } from '../shared/correctness/rxjs-no-nested-subscribe/index.js';
import { noNgZoneRule } from '../rules/correctness/no-ngzone.rule.js';
import { componentNoManualDetectChangesRule } from '../rules/correctness/component-no-manual-detect-changes.rule.js';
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
import { preferOnPushRule } from '../rules/performance/prefer-on-push.rule.js';
import { templateNoCallExpressionRule } from '../rules/performance/template-no-call-expression.rule.js';
import { templateTrackByRequiredRule } from '../rules/performance/template-trackby-required.rule.js';
import { templateNoObjectLiteralBindingRule } from '../rules/performance/template-no-object-literal-binding.rule.js';
import { templateNoArrayLiteralBindingRule } from '../rules/performance/template-no-array-literal-binding.rule.js';

import { noBypassSanitizationRule } from '../rules/security/no-bypass-sanitization.rule.js';
import { templateNoUnsafeBindingsRule } from '../rules/security/template-no-unsafe-bindings.rule.js';

import { noDocumentAccessRule } from '../rules/ssr/no-document-access.rule.js';
import { preferAfterRenderOverAfterViewInitRule } from '../rules/ssr/prefer-after-render-over-after-view-init.rule.js';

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

import { templatePreferControlFlowRule } from '../angular/template/template-prefer-control-flow/index.js';
import { templateNoAsyncPipeDuplicationRule } from '../rules/template/template-no-async-pipe-duplication.rule.js';
import { templateNoAsyncPipeRule } from '../rules/template/template-no-async-pipe.rule.js';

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

  register(signalNoSideEffectsInComputedRule, 'correctness');
  registry.registerDefinition(signalEffectDestroyScopedRule);
  registry.registerDefinition(rxjsNoNestedSubscribeRule);
  register(noNgZoneRule, 'correctness');
  register(componentNoManualDetectChangesRule, 'correctness');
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

  register(preferOnPushRule, 'performance');
  register(templateNoCallExpressionRule, 'performance');
  register(templateTrackByRequiredRule, 'performance');
  register(templateNoObjectLiteralBindingRule, 'performance');
  register(templateNoArrayLiteralBindingRule, 'performance');

  register(noBypassSanitizationRule, 'security');
  register(templateNoUnsafeBindingsRule, 'security');

  register(noDocumentAccessRule, 'ssr');
  register(preferAfterRenderOverAfterViewInitRule, 'ssr');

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
  register(templateNoAsyncPipeDuplicationRule, 'template');
  register(templateNoAsyncPipeRule, 'template');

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
