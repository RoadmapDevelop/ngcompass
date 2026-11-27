export const rules = '@ngcompass/rules';

export * from './rules/correctness/signal-no-side-effects-in-computed.rule.js';
export * from './angular/correctness/signal-effect-must-be-destroy-scoped/index.js';
export * from './shared/correctness/rxjs-no-nested-subscribe/index.js';
export * from './rules/correctness/no-ngzone.rule.js';
export * from './angular/correctness/no-changedetectorref/index.js';
export * from './angular/correctness/no-directive-accessor/index.js';
export * from './angular/correctness/no-providezonechangedetection/index.js';
export * from './angular/correctness/no-reactive-forms/index.js';
export * from './angular/correctness/no-zonejs-import/index.js';
export * from './angular/correctness/no-ngoninit/index.js';
export * from './angular/correctness/no-ngonchanges/index.js';
export * from './angular/correctness/no-ngdocheck/index.js';
export * from './angular/correctness/no-ngaftercontentinit/index.js';
export * from './angular/correctness/no-ngaftercontentchecked/index.js';
export * from './angular/correctness/no-ngafterviewinit/index.js';
export * from './angular/correctness/no-ngafterviewchecked/index.js';
export * from './angular/correctness/no-ngondestroy/index.js';

export * from './rules/performance/prefer-on-push.rule.js';
export * from './rules/performance/template-no-call-expression.rule.js';
export * from './rules/performance/template-trackby-required.rule.js';
export * from './rules/performance/template-no-object-literal-binding.rule.js';
export * from './rules/performance/template-no-array-literal-binding.rule.js';

export * from './rules/security/no-bypass-sanitization.rule.js';
export * from './rules/security/template-no-unsafe-bindings.rule.js';

export * from './rules/ssr/no-document-access.rule.js';
export * from './rules/ssr/prefer-after-render-over-after-view-init.rule.js';

export * from './rules/reactivity/rxjs-no-subscribe-in-component.rule.js';
export * from './angular/reactivity/rxjs-require-take-until-destroyed/index.js';
export * from './rules/reactivity/rxjs-avoid-subject-as-event-bus.rule.js';
export * from './rules/reactivity/rxjs-prefer-to-signal-for-template-state.rule.js';
export * from './rules/reactivity/to-signal-require-initial-value.rule.js';
export * from './rules/reactivity/signal-prefer-computed-over-sync-effect.rule.js';
export * from './rules/reactivity/signal-avoid-untracked-overuse.rule.js';

export * from './rules/modern-api/prefer-inject.rule.js';
export * from './rules/modern-api/signal-prefer-input-signal.rule.js';
export * from './rules/modern-api/signal-prefer-output-function.rule.js';
export * from './rules/modern-api/signal-prefer-model.rule.js';
export * from './rules/modern-api/no-view-decorator.rule.js';
export * from './rules/modern-api/no-content-decorator.rule.js';

export * from './angular/template/template-prefer-control-flow/index.js';
export * from './rules/template/template-no-async-pipe-duplication.rule.js';
export * from './rules/template/template-no-async-pipe.rule.js';

export * from './shared/testing/spec-no-focused-test/index.js';
export * from './angular/testing/index.js';

export {
  RuleRegistry,
  getRuleListEntries,
} from './registry/rule-registry.js';
export type { RegisterOptions, RulePlugin } from './models/index.js';

export {
  createBuiltinRuleRegistry,
  registerAllBuiltinRules,
} from './registry/register-all.js';
export {
  createRuleExecutionAdapter,
  registerRuleIntoRegistry,
  type RuleExecutionAdapter,
} from './execution/adapter.js';
export { type RuleHandler, RuleContextFactory } from '@ngcompass/engine';

export {
  resolveRules,
  getEnabledRules,
  getRulesByCategory,
  getRulesByDependencyType,
} from './resolution/resolver.js';
export {
  loadPreset,
  resolveExtendsChain,
  type PresetFileReader,
} from './resolution/loader.js';
export type { ResolveRulesOptions } from './resolution/resolver.js';
export {
  normalizeRuleConfig,
  isRuleEnabled,
  normalizeAllRules,
} from './resolution/normalize.js';
export {
  mergeRuleConfig,
  mergeRulesConfigs,
  applyOverrides,
} from './resolution/merger.js';
export { decideVersionGate } from './resolution/angular-version.js';
export type { VersionGateDecision } from './models/index.js';

export {
  builtinPresets,
  isBuiltinPreset,
  getBuiltinPreset,
  getPresetsForRule,
} from './presets/index.js';

export * from './recommendations.js';
export * from './rule-utils.js';
export type { AstNode, MaybeAstNode } from './models/index.js';
