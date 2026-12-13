import { describe, expect, it, vi } from 'vitest';

import {
  createMemoryPolicy,
  evaluatePreflightHeapAdvisory,
  resolveChildExecArgv,
} from '../../../../src/analysis/policies/memory-policy.js';

describe('MemoryPolicy', () => {
  it('triggers garbage collection only when heap pressure meets threshold', () => {
    let ratio = 0.5;
    const requestGc = vi.fn(() => true);
    const policy = createMemoryPolicy({
      pressureRatio: 0.8,
      getPressureRatio: () => ratio,
      requestGc,
    });

    expect(policy.checkPressureAndCollect()).toBe(false);
    expect(requestGc).not.toHaveBeenCalled();

    ratio = 0.85;
    expect(policy.checkPressureAndCollect()).toBe(true);
    expect(requestGc).toHaveBeenCalledTimes(1);
  });

  it('emits preflight heap advisory only for large workloads on low heaps', () => {
    const lowHeapBytes = 2 * 1024 ** 3;
    const highHeapBytes = 8 * 1024 ** 3;

    expect(evaluatePreflightHeapAdvisory(100, lowHeapBytes)).toBeUndefined();
    expect(evaluatePreflightHeapAdvisory(800, highHeapBytes)).toBeUndefined();

    const advisory = evaluatePreflightHeapAdvisory(800, lowHeapBytes);
    expect(advisory).toContain('Large type-aware workload');
    expect(advisory).toContain('2.0 GB');
  });

  it('resolves child execArgv with --expose-gc and preserves heap flags', () => {
    expect(resolveChildExecArgv([], undefined)).toEqual([
      '--expose-gc',
      '--max-old-space-size=4096',
    ]);
    expect(
      resolveChildExecArgv(['--max-old-space-size=8192'], undefined)
    ).toEqual(['--expose-gc', '--max-old-space-size=8192']);
    expect(resolveChildExecArgv([], '--max_old_space_size=6144')).toEqual([
      '--expose-gc',
    ]);
  });
});
