import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDiskCachePortAdapter } from '../../../../src/infrastructure/index.js';
import {
  createMemoryCachePort,
  defineCapability,
  InfrastructureErrorCollector,
  requireCapability,
  type ArtifactProvider,
} from '../../../../src/core/index.js';
import {
  buildVersionedArtifactCacheKey,
  createCachedArtifactStore,
  type ArtifactCacheCodec,
} from '../../../../src/analysis/artifacts/index.js';

const CAP_SRC = defineCapability<{ content: string }>('cached.src', '1.0.0');
const CAP_PARSED = defineCapability<{ tokens: string[] }>(
  'cached.parsed',
  '1.0.0'
);
const CAP_LIVE = defineCapability<{ liveRef: symbol }>('cached.live', '1.0.0');

const PARSED_CODEC: ArtifactCacheCodec<{ tokens: string[] }> = {
  serialize: (val) => ({ tokens: [...val.tokens] }),
  deserialize: (payload) => {
    const obj = payload as { tokens?: unknown };
    if (!obj || !Array.isArray(obj.tokens)) {
      throw new Error('Malformed cached tokens payload');
    }
    return { tokens: obj.tokens as string[] };
  },
};

describe('CachedArtifactStore (ARC-24)', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'ngcompass-cached-store-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('persists serializable artifacts to disk CachePort and serves warm hits across fresh store instances', async () => {
    const diskCache = createDiskCachePortAdapter({
      path: path.join(tempDir, 'artifacts'),
    });
    const parseSpy = vi.fn((content: string) => ({
      tokens: content.trim().split(/\s+/),
    }));

    const makeProviders = (): ArtifactProvider<unknown>[] => [
      {
        provides: CAP_SRC,
        scope: 'file',
        dependsOn: [],
        compute: () => ({ content: 'export class Demo {}' }),
      },
      {
        provides: CAP_PARSED,
        scope: 'file',
        dependsOn: [requireCapability(CAP_SRC)],
        compute: (ctx) => parseSpy(ctx.dependencies.require(CAP_SRC).content),
      },
    ];

    const codecs = new Map<string, ArtifactCacheCodec<unknown>>([
      [CAP_PARSED.id, PARSED_CODEC],
    ]);

    const coldStore = createCachedArtifactStore({
      workspaceRoot: tempDir,
      projectId: 'app',
      projectConfigHash: 'cfg-1',
      frameworkAdapterId: 'angular',
      frameworkAdapterVersion: '19.1.0',
      parserVersion: '0.112.0',
      providers: makeProviders(),
      persistentCache: diskCache,
      codecs,
    });

    const coldArtifact = await coldStore.getArtifact(CAP_PARSED, 'src/demo.ts');
    expect(coldArtifact.source).toBe('computed');
    expect(coldArtifact.value.tokens).toEqual(['export', 'class', 'Demo', '{}']);
    expect(parseSpy).toHaveBeenCalledTimes(1);
    coldStore.dispose();

    // Fresh store instance hits L2 disk cache without recomputing!
    const warmStore = createCachedArtifactStore({
      workspaceRoot: tempDir,
      projectId: 'app',
      projectConfigHash: 'cfg-1',
      frameworkAdapterId: 'angular',
      frameworkAdapterVersion: '19.1.0',
      parserVersion: '0.112.0',
      providers: makeProviders(),
      persistentCache: diskCache,
      codecs,
    });

    const warmArtifact = await warmStore.getArtifact(CAP_PARSED, 'src/demo.ts');
    expect(warmArtifact.source).toBe('disk');
    expect(warmArtifact.value.tokens).toEqual(['export', 'class', 'Demo', '{}']);
    expect(parseSpy).toHaveBeenCalledTimes(1);
    expect(warmStore.getMetrics().byCapability[CAP_PARSED.id]?.diskHits).toBe(1);
  });

  it('recovers safely from corrupted persistent cache entries without crashing', async () => {
    const persistentCache = createMemoryCachePort<unknown>();
    const errorCollector = new InfrastructureErrorCollector();
    const parseSpy = vi.fn(() => ({ tokens: ['rebuilt'] }));

    const providers: ArtifactProvider<unknown>[] = [
      {
        provides: CAP_SRC,
        scope: 'file',
        dependsOn: [],
        compute: () => ({ content: 'rebuilt' }),
      },
      {
        provides: CAP_PARSED,
        scope: 'file',
        dependsOn: [requireCapability(CAP_SRC)],
        compute: parseSpy,
      },
    ];

    const codecs = new Map<string, ArtifactCacheCodec<unknown>>([
      [CAP_PARSED.id, PARSED_CODEC],
    ]);

    const firstStore = createCachedArtifactStore({
      workspaceRoot: tempDir,
      projectId: 'app',
      projectConfigHash: 'cfg-1',
      frameworkAdapterId: 'angular',
      frameworkAdapterVersion: '19.1.0',
      parserVersion: '0.112.0',
      providers,
      persistentCache,
      codecs,
    });

    const srcArtifact = await firstStore.getArtifact(CAP_SRC, 'src/a.ts');
    const persistedKey = buildVersionedArtifactCacheKey({
      frameworkAdapterId: 'angular',
      frameworkAdapterVersion: '19.1.0',
      parserVersion: '0.112.0',
      projectId: 'app',
      projectConfigHash: 'cfg-1',
      capabilityId: CAP_PARSED.id,
      capabilityVersion: CAP_PARSED.version,
      subject: 'src/a.ts',
      contentHash: srcArtifact.contentHash,
      dependencyHashes: [srcArtifact.contentHash],
    });

    // Inject corrupted payload directly into persistent CachePort.
    await persistentCache.set(persistedKey, {
      schemaVersion: 'v1',
      capabilityId: CAP_PARSED.id,
      capabilityVersion: CAP_PARSED.version,
      contentHash: 'bad',
      payload: { tokens: 'NOT_AN_ARRAY' },
    });

    const recoveryStore = createCachedArtifactStore({
      workspaceRoot: tempDir,
      projectId: 'app',
      projectConfigHash: 'cfg-1',
      frameworkAdapterId: 'angular',
      frameworkAdapterVersion: '19.1.0',
      parserVersion: '0.112.0',
      providers,
      persistentCache,
      codecs,
      errorCollector,
    });

    const recovered = await recoveryStore.getArtifact(CAP_PARSED, 'src/a.ts');
    expect(recovered.source).toBe('computed');
    expect(recovered.value).toEqual({ tokens: ['rebuilt'] });
    expect(parseSpy).toHaveBeenCalledTimes(1);
    expect(recoveryStore.getMetrics().totalCorruptions).toBe(1);
    expect(errorCollector.errors).toHaveLength(1);
    expect(errorCollector.errors[0]?.type).toBe('CacheCorruption');
  });

  it('keeps non-serializable capabilities run-local without writing to persistentCache', async () => {
    const persistentCache = createMemoryCachePort<unknown>();
    const setSpy = vi.spyOn(persistentCache, 'set');
    const liveSymbol = Symbol('TypeChecker');

    const store = createCachedArtifactStore({
      workspaceRoot: tempDir,
      projectId: 'app',
      projectConfigHash: 'cfg-1',
      frameworkAdapterId: 'angular',
      frameworkAdapterVersion: '19.1.0',
      parserVersion: '0.112.0',
      providers: [
        {
          provides: CAP_LIVE,
          scope: 'project',
          dependsOn: [],
          compute: () => ({ liveRef: liveSymbol }),
        },
      ],
      persistentCache,
      codecs: new Map(),
    });

    const v1 = await store.get(CAP_LIVE);
    const v2 = await store.get(CAP_LIVE);
    expect(v1.liveRef).toBe(liveSymbol);
    expect(v1).toBe(v2);
    expect(setSpy).not.toHaveBeenCalled();
  });
});
