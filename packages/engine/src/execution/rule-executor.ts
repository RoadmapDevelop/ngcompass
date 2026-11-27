import type {
  BatchRuleExecutorFn,
  RuleCheckerFn,
  RuleExecutor,
} from '../models/index.js';

export type { RuleExecutor } from '../models/index.js';

export function createRuleExecutor(
  executeBatch: BatchRuleExecutorFn,
  hasRule: RuleCheckerFn
): RuleExecutor {
  return Object.freeze({ executeBatch, hasRule });
}

const _unConfiguredMsg =
  '[ngcompass] Rule executor not configured. ' +
  'Pass a RuleExecutor created via createRuleExecutor() to execution APIs.';

let _executor: BatchRuleExecutorFn = () => {
  throw new Error(_unConfiguredMsg);
};
let _checker: RuleCheckerFn = () => false;

export function configureRuleExecutor(
  executor: BatchRuleExecutorFn,
  checker: RuleCheckerFn
): void {
  _executor = executor;
  _checker = checker;
}

export function getConfiguredExecutor(): BatchRuleExecutorFn {
  return _executor;
}

export function getConfiguredChecker(): RuleCheckerFn {
  return _checker;
}
