/**
 * @fileoverview L1 memory and L2 persistent cache lookup helpers for CachedArtifactStore.
 */
import type {
  Artifact,
  ArtifactProvider,
  CachePort,
  CapabilityToken,
  InfrastructureErrorCollector,
} from '../../core/index.js';
import type { ArtifactMetricsCollector } from './artifact-metrics.js';
import {
  freezeArtifactEnvelope,
  readPersistedArtifact,
  writePersistedArtifact,
  type ArtifactCacheCodec,
} from './artifact-persistence.js';

export interface ArtifactCacheLookupContext {
  readonly memoryCache?: CachePort<unknown>;
  readonly persistentCache?: CachePort<unknown>;
  readonly metrics: ArtifactMetricsCollector;
  readonly errorCollector?: InfrastructureErrorCollector;
  readonly recordDependencies: (localKey: string, depKeys: readonly string[]) => void;
  readonly rememberArtifact: (localKey: string, artifact: Artifact<unknown>) => void;
}

export function restoreCachedArtifact<T>(
  ctx: ArtifactCacheLookupContext,
  params: {
    readonly localKey: string;
    readonly provider: ArtifactProvider<T>;
    readonly subjectKey: string;
    readonly contentHash: string;
    readonly value: T;
    readonly depKeys: readonly string[];
    readonly source: 'memory' | 'disk';
  }
): Artifact<T> {
  ctx.recordDependencies(params.localKey, params.depKeys);
  const restored = freezeArtifactEnvelope({
    key: params.localKey,
    provider: params.provider,
    subject: params.subjectKey,
    contentHash: params.contentHash,
    value: params.value,
    dependencies: params.depKeys,
    source: params.source,
  });
  ctx.rememberArtifact(params.localKey, restored);
  return restored;
}

export async function tryReadCachedArtifact<T>(
  ctx: ArtifactCacheLookupContext,
  params: {
    readonly capability: CapabilityToken<T>;
    readonly provider: ArtifactProvider<T>;
    readonly localKey: string;
    readonly persistentKey: string;
    readonly subjectKey: string;
    readonly depKeys: readonly string[];
    readonly codec: ArtifactCacheCodec<unknown>;
    readonly startMs: number;
  }
): Promise<Artifact<T> | undefined> {
  if (ctx.memoryCache) {
    const memHit = (await ctx.memoryCache.get(params.persistentKey)) as
      | Artifact<T>
      | undefined;
    if (memHit) {
      ctx.metrics.recordMemoryHit(params.capability.id);
      return restoreCachedArtifact(ctx, {
        localKey: params.localKey,
        provider: params.provider,
        subjectKey: params.subjectKey,
        contentHash: memHit.contentHash,
        value: memHit.value,
        depKeys: params.depKeys,
        source: 'memory',
      });
    }
  }

  if (ctx.persistentCache) {
    const diskHit = await readPersistedArtifact({
      cache: ctx.persistentCache,
      capability: params.capability,
      cacheKey: params.persistentKey,
      codec: params.codec,
      metrics: ctx.metrics,
      errorCollector: ctx.errorCollector,
    });
    if (diskHit) {
      ctx.metrics.recordDiskHit(
        params.capability.id,
        performance.now() - params.startMs
      );
      const restored = restoreCachedArtifact(ctx, {
        localKey: params.localKey,
        provider: params.provider,
        subjectKey: params.subjectKey,
        contentHash: diskHit.contentHash,
        value: diskHit.value,
        depKeys: params.depKeys,
        source: 'disk',
      });
      await ctx.memoryCache?.set(params.persistentKey, restored);
      return restored;
    }
  }

  return undefined;
}

export async function persistComputedArtifact<T>(
  ctx: ArtifactCacheLookupContext,
  params: {
    readonly capability: CapabilityToken<T>;
    readonly persistentKey: string;
    readonly contentHash: string;
    readonly value: T;
    readonly artifact: Artifact<T>;
    readonly codec: ArtifactCacheCodec<unknown>;
  }
): Promise<void> {
  await ctx.memoryCache?.set(params.persistentKey, params.artifact);
  if (ctx.persistentCache) {
    await writePersistedArtifact({
      cache: ctx.persistentCache,
      capability: params.capability,
      cacheKey: params.persistentKey,
      contentHash: params.contentHash,
      value: params.value,
      codec: params.codec,
    });
  }
}
