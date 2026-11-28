import {
  eraseRuleDefinition,
  type RuleDefinition,
} from '../../../core/index.js';
import { preferInjectRule } from './prefer-inject-over-constructor-di/index.js';
import { signalPreferInputSignalRule } from './signal-prefer-input-signal/index.js';
import { signalPreferOutputFunctionRule } from './signal-prefer-output-function/index.js';
import { signalPreferModelRule } from './signal-prefer-model/index.js';
import { noViewDecoratorRule } from './no-view-decorator/index.js';
import { noContentDecoratorRule } from './no-content-decorator/index.js';

export {
  preferInjectRule,
  signalPreferInputSignalRule,
  signalPreferOutputFunctionRule,
  signalPreferModelRule,
  noViewDecoratorRule,
  noContentDecoratorRule,
};

export const angularModernizationRules: readonly RuleDefinition<
  unknown,
  unknown
>[] = Object.freeze([
  eraseRuleDefinition(preferInjectRule),
  eraseRuleDefinition(signalPreferInputSignalRule),
  eraseRuleDefinition(signalPreferOutputFunctionRule),
  eraseRuleDefinition(signalPreferModelRule),
  eraseRuleDefinition(noViewDecoratorRule),
  eraseRuleDefinition(noContentDecoratorRule),
]);
