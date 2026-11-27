import type { RuleDefinition } from '../../../core/index.js';
import { preferOnPushRule } from './prefer-on-push-component-change-detection/index.js';
import { templateNoCallExpressionRule } from './template-no-call-expression/index.js';
import { templateTrackByRequiredRule } from './template-trackby-required/index.js';
import { templateNoObjectLiteralBindingRule } from './template-no-object-literal-binding/index.js';
import { templateNoArrayLiteralBindingRule } from './template-no-array-literal-binding/index.js';

export { preferOnPushRule } from './prefer-on-push-component-change-detection/index.js';
export { templateNoCallExpressionRule } from './template-no-call-expression/index.js';
export { templateTrackByRequiredRule } from './template-trackby-required/index.js';
export { templateNoObjectLiteralBindingRule } from './template-no-object-literal-binding/index.js';
export { templateNoArrayLiteralBindingRule } from './template-no-array-literal-binding/index.js';

export const angularPerformanceRules: readonly RuleDefinition<
  unknown,
  unknown
>[] = Object.freeze([
  preferOnPushRule as unknown as RuleDefinition<unknown, unknown>,
  templateNoCallExpressionRule as unknown as RuleDefinition<unknown, unknown>,
  templateTrackByRequiredRule as unknown as RuleDefinition<unknown, unknown>,
  templateNoObjectLiteralBindingRule as unknown as RuleDefinition<unknown, unknown>,
  templateNoArrayLiteralBindingRule as unknown as RuleDefinition<unknown, unknown>,
]);
