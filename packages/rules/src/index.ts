export const rules = '@ngcompass/rules';

export * from './shared/index.js';
export * from './angular/index.js';
export {
  builtinRules,
  RECOMMENDATIONS,
  CODE_EXAMPLES,
} from './catalog.js';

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

export * from './inspection/index.js';
export type { AstNode, MaybeAstNode } from './models/index.js';
