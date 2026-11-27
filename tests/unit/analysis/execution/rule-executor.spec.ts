import { describe, it, expect, vi } from 'vitest';
import { createRuleExecutor } from '../../../../src/analysis/execution/rule-executor.js';

describe('createRuleExecutor (ARC-14)', () => {
  it('creates an immutable, isolated RuleExecutor instance', () => {
    const mockExecutor = vi.fn(() => []);
    const mockChecker = vi.fn((name: string) => name === 'test-rule');
    const executor = createRuleExecutor(mockExecutor, mockChecker);

    expect(Object.isFrozen(executor)).toBe(true);
    expect(executor.executeBatch).toBe(mockExecutor);
    expect(executor.hasRule).toBe(mockChecker);
    expect(executor.hasRule('test-rule')).toBe(true);
    expect(executor.hasRule('other-rule')).toBe(false);
  });

  it('keeps independent RuleExecutor instances completely isolated', () => {
    const first = createRuleExecutor(
      () => [{ ruleName: 'rule-a', failures: [] }],
      (name) => name === 'rule-a'
    );
    const second = createRuleExecutor(
      () => [{ ruleName: 'rule-b', failures: [] }],
      (name) => name === 'rule-b'
    );

    expect(first.hasRule('rule-a')).toBe(true);
    expect(first.hasRule('rule-b')).toBe(false);
    expect(second.hasRule('rule-a')).toBe(false);
    expect(second.hasRule('rule-b')).toBe(true);
  });
});
