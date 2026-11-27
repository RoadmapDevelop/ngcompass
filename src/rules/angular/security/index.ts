import type { RuleDefinition } from '../../../core/index.js';
import { noBypassSanitizationRule } from './no-bypass-sanitization/index.js';
import { templateNoUnsafeBindingsRule } from './template-no-unsafe-bindings/index.js';

export { noBypassSanitizationRule } from './no-bypass-sanitization/index.js';
export { templateNoUnsafeBindingsRule } from './template-no-unsafe-bindings/index.js';

export const angularSecurityRules: readonly RuleDefinition<unknown, unknown>[] =
  Object.freeze([
    noBypassSanitizationRule as unknown as RuleDefinition<unknown, unknown>,
    templateNoUnsafeBindingsRule as unknown as RuleDefinition<unknown, unknown>,
  ]);
