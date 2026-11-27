import type { RuleContext, RuleResult } from '../../core/index.js';

export type BatchRuleExecutorFn = (
  ruleNames: ReadonlyArray<string>,
  context: RuleContext
) => ReadonlyArray<RuleResult>;

export type RuleCheckerFn = (ruleName: string) => boolean;

export interface RuleExecutor {
  readonly executeBatch: BatchRuleExecutorFn;
  readonly hasRule: RuleCheckerFn;
}
