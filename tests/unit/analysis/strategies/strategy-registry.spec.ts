import { describe, expect, it, vi } from 'vitest';

import { createAnalysisSession } from '../../../../src/analysis/analysis/analysis-session.js';
import {
  createExecutionStrategyRegistry,
  type ExecutionPlanSlice,
  type ExecutionStrategy,
  type ExecutionStrategyContext,
} from '../../../../src/analysis/strategies/index.js';

function makeContext(): ExecutionStrategyContext {
  return {
    options: { rootDir: '/workspace' },
    session: createAnalysisSession(),
    effectiveMaxWorkers: 2,
    parallelThreshold: 150,
    startTime: 0,
  };
}

function makeSlice(
  capabilityClass: ExecutionPlanSlice['capabilityClass'] = 'syntax'
): ExecutionPlanSlice {
  return {
    capabilityClass,
    tasks: [],
    rootDir: '/workspace',
  };
}

function makeStrategy(
  overrides: Partial<ExecutionStrategy> & { id: string }
): ExecutionStrategy {
  return {
    capabilityClasses: ['syntax'],
    priority: 0,
    supports: () => true,
    execute: vi.fn().mockResolvedValue({
      strategyId: overrides.id,
      capabilityClass: 'syntax',
      results: [],
      parseErrors: [],
      durationMs: 0,
    }),
    ...overrides,
  };
}

describe('ExecutionStrategyRegistry', () => {
  it('selects the highest-priority supporting strategy for a capability class', () => {
    const low = makeStrategy({ id: 'low', priority: 10 });
    const high = makeStrategy({ id: 'high', priority: 20 });
    const registry = createExecutionStrategyRegistry([low, high]);

    const selected = registry.select(makeSlice('syntax'), makeContext());
    expect(selected?.id).toBe('high');
  });

  it('falls back to a lower-priority strategy when higher-priority returns supports() = false', () => {
    const low = makeStrategy({ id: 'in-process', priority: 10 });
    const high = makeStrategy({
      id: 'worker',
      priority: 20,
      supports: () => false,
    });
    const registry = createExecutionStrategyRegistry([low, high]);

    const selected = registry.select(makeSlice('syntax'), makeContext());
    expect(selected?.id).toBe('in-process');
  });

  it('preserves registration order when priorities are equal', () => {
    const first = makeStrategy({ id: 'first', priority: 10 });
    const second = makeStrategy({ id: 'second', priority: 10 });
    const registry = createExecutionStrategyRegistry([first, second]);

    expect(registry.select(makeSlice('syntax'), makeContext())?.id).toBe('first');
  });

  it('replaces an existing strategy with the same id cleanly', () => {
    const original = makeStrategy({ id: 'syntax', priority: 10 });
    const replacement = makeStrategy({
      id: 'syntax',
      priority: 10,
      supports: () => false,
    });
    const registry = createExecutionStrategyRegistry([original]);
    registry.register(replacement);

    expect(registry.list()).toHaveLength(1);
    expect(registry.select(makeSlice('syntax'), makeContext())).toBeUndefined();
  });

  it('filters list() by capability class and throws in selectOrThrow() when unmatched', () => {
    const syntax = makeStrategy({ id: 's', capabilityClasses: ['syntax'] });
    const typeAware = makeStrategy({
      id: 't',
      capabilityClasses: ['type-aware'],
    });
    const registry = createExecutionStrategyRegistry([syntax, typeAware]);

    expect(registry.list('type-aware').map((s) => s.id)).toEqual(['t']);
    expect(() =>
      registry.selectOrThrow(makeSlice('project'), makeContext())
    ).toThrow(/project/);
  });
});
