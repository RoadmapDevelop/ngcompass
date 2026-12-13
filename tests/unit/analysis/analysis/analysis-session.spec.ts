import { describe, expect, it, vi } from 'vitest';
import { createAnalysisSession } from '../../../../src/analysis/analysis/analysis-session.js';
import { runAnalysis } from '../../../../src/analysis/coordinator/analysis-coordinator.js';
import type { ExecutionPlanOutput } from '../../../../src/analysis/index.js';

describe('AnalysisSession (ARC-15)', () => {
  it('isolates ephemeral caches across concurrent sessions', () => {
    const sessionA = createAnalysisSession({ id: 'session-a' });
    const sessionB = createAnalysisSession({ id: 'session-b' });

    const cacheA = sessionA.getOrCreateCache<string, number>('ast');
    const cacheB = sessionB.getOrCreateCache<string, number>('ast');

    cacheA.set('app.component.ts', 1);
    cacheB.set('app.component.ts', 2);

    expect(cacheA).not.toBe(cacheB);
    expect(cacheA.get('app.component.ts')).toBe(1);
    expect(cacheB.get('app.component.ts')).toBe(2);

    sessionA.dispose();
    expect(sessionA.disposed).toBe(true);
    expect(cacheA.size).toBe(0);
    expect(sessionB.disposed).toBe(false);
    expect(cacheB.get('app.component.ts')).toBe(2);

    sessionB.dispose();
    expect(cacheB.size).toBe(0);
  });

  it('invokes disposers in LIFO order, handles errors safely, and is idempotent', () => {
    const session = createAnalysisSession();
    const order: string[] = [];

    session.registerDisposer(() => order.push('first'));
    session.registerDisposer(() => {
      order.push('throwing');
      throw new Error('cleanup failure');
    });
    session.registerDisposer(() => order.push('third'));

    const cache = session.getOrCreateCache<string, string>('symbols');
    cache.set('k', 'v');

    session.dispose();
    session.dispose();

    expect(order).toEqual(['third', 'throwing', 'first']);
    expect(cache.size).toBe(0);
    expect(() => session.getOrCreateCache('symbols')).toThrow(/disposed/i);

    const lateDisposer = vi.fn();
    session.registerDisposer(lateDisposer);
    expect(lateDisposer).toHaveBeenCalledTimes(1);
  });

  it('forwards external AbortSignal cancellation and stops forwarding after dispose', () => {
    const external = new AbortController();
    const session = createAnalysisSession({ signal: external.signal });

    expect(session.signal.aborted).toBe(false);
    expect(() => session.throwIfAborted()).not.toThrow();

    external.abort(new Error('user cancelled'));
    expect(session.signal.aborted).toBe(true);
    expect(() => session.throwIfAborted()).toThrow('user cancelled');

    const alreadyAborted = new AbortController();
    alreadyAborted.abort('pre-aborted');
    const session2 = createAnalysisSession({ signal: alreadyAborted.signal });
    expect(session2.signal.aborted).toBe(true);
    expect(() => session2.throwIfAborted()).toThrow(/pre-aborted/);

    const external3 = new AbortController();
    const session3 = createAnalysisSession({ signal: external3.signal });
    session3.dispose();
    external3.abort('after-dispose');
    expect(session3.signal.aborted).toBe(false);
  });

  it('aborts runAnalysis immediately when given an aborted signal', async () => {
    const controller = new AbortController();
    controller.abort(new Error('cancelled before start'));

    const emptyPlan: ExecutionPlanOutput = {
      tasks: [],
      skippedTasks: [],
      cachedResults: new Map(),
      stats: {
        totalFiles: 0,
        totalRules: 0,
        totalTasks: 0,
        cachedTasks: 0,
        executableTasks: 0,
      },
    };

    const result = await runAnalysis(emptyPlan, {
      rootDir: '/tmp/aborted',
      signal: controller.signal,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain('cancelled before start');
    }
  });
});
