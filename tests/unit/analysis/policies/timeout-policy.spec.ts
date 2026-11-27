import { describe, expect, it, vi } from 'vitest';

import {
  computeAdaptiveFileBudget,
  createTimeoutPolicy,
  createWatchdog,
  withTimeout,
} from '../../../../src/analysis/policies/timeout-policy.js';

describe('TimeoutPolicy', () => {
  it('computes explicit, cold-start, clamped floor, scaled, and ceiling budgets', () => {
    expect(computeAdaptiveFileBudget(2500, 10, 5000)).toBe(2500);
    expect(computeAdaptiveFileBudget(undefined, 0, 0)).toBe(30_000);
    expect(computeAdaptiveFileBudget(undefined, 5, 20)).toBe(1000);
    expect(computeAdaptiveFileBudget(undefined, 5, 1500)).toBe(12_000);
    expect(computeAdaptiveFileBudget(undefined, 5, 10_000)).toBe(30_000);
  });

  it('arms, re-arms, and disarms a Watchdog timer cleanly', () => {
    vi.useFakeTimers();
    try {
      const watchdog = createWatchdog();
      const first = vi.fn();
      const second = vi.fn();

      watchdog.arm(50, first);
      vi.advanceTimersByTime(30);
      watchdog.arm(50, second);
      vi.advanceTimersByTime(40);
      expect(first).not.toHaveBeenCalled();
      expect(second).not.toHaveBeenCalled();

      vi.advanceTimersByTime(20);
      expect(second).toHaveBeenCalledTimes(1);

      const third = vi.fn();
      watchdog.arm(50, third);
      watchdog.disarm();
      vi.advanceTimersByTime(100);
      expect(third).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('resolves or rejects with timeout error in withTimeout()', async () => {
    const fast = await withTimeout(async () => 42, 100, 'expired');
    expect(fast).toBe(42);

    await expect(
      withTimeout(
        () => new Promise<void>(() => undefined),
        20,
        'timed-out-by-policy'
      )
    ).rejects.toThrow('timed-out-by-policy');
  });

  it('exposes configured build and file budgets via createTimeoutPolicy()', () => {
    const policy = createTimeoutPolicy({
      explicitFileTimeoutMs: 4200,
      childBuildTimeoutMs: 9000,
    });
    expect(policy.childBuildTimeoutMs).toBe(9000);
    expect(policy.computeFileBudgetMs(3, 500)).toBe(4200);
  });
});
