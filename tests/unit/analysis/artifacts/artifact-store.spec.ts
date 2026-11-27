import { describe, expect, it, vi } from 'vitest';
import {
  defineCapability,
  requireCapability,
  type ArtifactProvider,
} from '../../../../src/core/index.js';
import { createAnalysisSession } from '../../../../src/analysis/analysis/analysis-session.js';
import { createAnalysisArtifactStore } from '../../../../src/analysis/artifacts/index.js';

const CAP_RAW = defineCapability<{ content: string }>('test.raw', '1.0.0');
const CAP_TOKENS = defineCapability<{ tokens: string[] }>(
  'test.tokens',
  '1.0.0'
);
const CAP_SUMMARY = defineCapability<{ count: number }>(
  'test.summary',
  '1.0.0'
);

describe('AnalysisArtifactStore (ARC-22)', () => {
  it('coalesces concurrent in-flight requests so provider.compute runs strictly once', async () => {
    let resolveWork!: (val: { content: string }) => void;
    const computeSpy = vi.fn(
      () =>
        new Promise<{ content: string }>((resolve) => {
          resolveWork = resolve;
        })
    );

    const provider: ArtifactProvider<{ content: string }> = {
      provides: CAP_RAW,
      scope: 'file',
      dependsOn: [],
      compute: computeSpy,
    };

    const store = createAnalysisArtifactStore({
      workspaceRoot: '/repo',
      providers: [provider],
    });

    const p1 = store.get(CAP_RAW, 'src/a.ts');
    const p2 = store.get(CAP_RAW, 'src/a.ts');
    const p3 = store.getArtifact(CAP_RAW, 'src/a.ts');

    resolveWork({ content: 'const x = 1;' });
    const [v1, v2, a3] = await Promise.all([p1, p2, p3]);

    expect(computeSpy).toHaveBeenCalledTimes(1);
    expect(v1).toBe(v2);
    expect(v1).toBe(a3.value);
    expect(store.has(CAP_RAW, 'src/a.ts')).toBe(true);

    const metrics = store.getMetrics().byCapability['test.raw'];
    expect(metrics?.misses).toBe(1);
    expect(metrics?.coalescedWaits).toBe(2);
  });

  it('tracks direct and transitive artifact dependency edges accurately', async () => {
    const rawProvider: ArtifactProvider<{ content: string }> = {
      provides: CAP_RAW,
      scope: 'file',
      dependsOn: [],
      compute: () => ({ content: 'alpha beta gamma' }),
    };
    const tokensProvider: ArtifactProvider<{ tokens: string[] }> = {
      provides: CAP_TOKENS,
      scope: 'file',
      dependsOn: [requireCapability(CAP_RAW)],
      compute: (ctx) => ({
        tokens: ctx.dependencies.require(CAP_RAW).content.split(' '),
      }),
    };
    const summaryProvider: ArtifactProvider<{ count: number }> = {
      provides: CAP_SUMMARY,
      scope: 'file',
      dependsOn: [requireCapability(CAP_TOKENS)],
      compute: (ctx) => ({
        count: ctx.dependencies.require(CAP_TOKENS).tokens.length,
      }),
    };

    const store = createAnalysisArtifactStore({
      workspaceRoot: '/repo',
      providers: [rawProvider, tokensProvider, summaryProvider],
    });

    const summaryArtifact = await store.getArtifact(CAP_SUMMARY, 'src/a.ts');
    const tokensArtifact = await store.getArtifact(CAP_TOKENS, 'src/a.ts');
    const rawArtifact = await store.getArtifact(CAP_RAW, 'src/a.ts');

    expect(summaryArtifact.value).toEqual({ count: 3 });
    expect(store.getDependencies(summaryArtifact.key)).toEqual([
      tokensArtifact.key,
    ]);
    expect(store.getTransitiveDependencies(summaryArtifact.key)).toEqual(
      [rawArtifact.key, tokensArtifact.key].sort()
    );
    expect(summaryArtifact.contentHash).toBeTruthy();
  });

  it('detects circular provider dependencies deterministically', async () => {
    const capA = defineCapability<number>('cycle.a', '1.0.0');
    const capB = defineCapability<number>('cycle.b', '1.0.0');

    const store = createAnalysisArtifactStore({
      workspaceRoot: '/repo',
      providers: [
        {
          provides: capA,
          scope: 'file',
          dependsOn: [requireCapability(capB)],
          compute: () => 1,
        },
        {
          provides: capB,
          scope: 'file',
          dependsOn: [requireCapability(capA)],
          compute: () => 2,
        },
      ],
    });

    await expect(store.get(capA, 'src/cycle.ts')).rejects.toThrow(
      /Circular ArtifactProvider dependency/
    );
  });

  it('evicts failed in-flight computations so subsequent calls can retry', async () => {
    let attempt = 0;
    const provider: ArtifactProvider<{ content: string }> = {
      provides: CAP_RAW,
      scope: 'file',
      dependsOn: [],
      compute: async () => {
        attempt++;
        if (attempt === 1) throw new Error('transient failure');
        return { content: 'recovered' };
      },
    };

    const store = createAnalysisArtifactStore({
      workspaceRoot: '/repo',
      providers: [provider],
    });

    await expect(store.get(CAP_RAW, 'src/retry.ts')).rejects.toThrow(
      'transient failure'
    );
    expect(store.has(CAP_RAW, 'src/retry.ts')).toBe(false);

    const recovered = await store.get(CAP_RAW, 'src/retry.ts');
    expect(recovered).toEqual({ content: 'recovered' });
    expect(attempt).toBe(2);
  });

  it('disposes retained artifacts automatically when AnalysisSession disposes', async () => {
    const session = createAnalysisSession();
    const store = createAnalysisArtifactStore({
      workspaceRoot: '/repo',
      session,
      providers: [
        {
          provides: CAP_RAW,
          scope: 'file',
          dependsOn: [],
          compute: () => ({ content: 'ephemeral' }),
        },
      ],
    });

    await store.get(CAP_RAW, 'src/a.ts');
    expect(store.has(CAP_RAW, 'src/a.ts')).toBe(true);

    session.dispose();
    expect(store.has(CAP_RAW, 'src/a.ts')).toBe(false);
    await expect(store.get(CAP_RAW, 'src/a.ts')).rejects.toThrow(/dispose/i);
  });
});
