import type {
  BatchRuleExecutorFn,
  RuleCheckerFn,
  RuleExecutor,
} from '../models/index.js';

export type { RuleExecutor } from '../models/index.js';

export const NOOP_RULE_EXECUTOR: RuleExecutor = Object.freeze({
  executeBatch: () => [],
  hasRule: () => false,
});

export function createRuleExecutor(
  executeBatch: BatchRuleExecutorFn,
  hasRule: RuleCheckerFn
): RuleExecutor {
  return Object.freeze({ executeBatch, hasRule });
}
