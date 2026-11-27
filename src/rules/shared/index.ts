import type { RuleDefinition } from '../../core/index.js';
import { rxjsNoNestedSubscribeRule } from './correctness/rxjs-no-nested-subscribe/index.js';
import { specNoFocusedTestRule } from './testing/spec-no-focused-test/index.js';

export { rxjsNoNestedSubscribeRule } from './correctness/rxjs-no-nested-subscribe/index.js';
export { specNoFocusedTestRule } from './testing/spec-no-focused-test/index.js';

export const sharedRules: readonly RuleDefinition<unknown, unknown>[] =
  Object.freeze([
    rxjsNoNestedSubscribeRule as unknown as RuleDefinition<unknown, unknown>,
    specNoFocusedTestRule as unknown as RuleDefinition<unknown, unknown>,
  ]);
