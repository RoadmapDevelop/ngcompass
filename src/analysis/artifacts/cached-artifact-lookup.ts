/**
 * @fileoverview L1 memory and L2 persistent cache lookup helpers for CachedArtifactStore.
 */
import {
  createCapabilityReader,
  serializeCapabilityKey,
  type Artifact,
  type ArtifactProvider,
  type CachePort,
  type CapabilityToken,
  type InfrastructureErrorCollector,
} from '../../core/index.js';
import {
  deriveArtifactContentHash,
  type NormalizedArtifactSubject,
} from './artifact-key.js';
import type { ArtifactMetricsCollector } from './artifact-metrics.js';
import {
  buildPersistentArtifactKey,
  freezeArtifactEnvelope,
  readPersistedArtifact,
  writePersistedArtifact,
  type ArtifactCacheCodec,
  type PersistentKeyNamespace,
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

export interface ReadCachedArtifactParams<T> {
  readonly capability: CapabilityToken<T>;
  readonly provider: ArtifactProvider<T>;
  readonly localKey: string;
  readonly persistentKey: string;
  readonly subjectKey: string;
  readonly depKeys: readonly string[];
  readonly codec: ArtifactCacheCodec<unknown>;
  readonly startMs: number;
}

async function tryReadMemoryCache<T>(
  ctx: ArtifactCacheLookupContext,
  params: ReadCachedArtifactParams<T>
): Promise<Artifact<T> | undefined> {
  if (!ctx.memoryCache) return undefined;
  const memHit = (await ctx.memoryCache.get(params.persistentKey)) as
    | Artifact<T>
    | undefined;
  if (!memHit) return undefined;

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

async function tryReadPersistentCache<T>(
  ctx: ArtifactCacheLookupContext,
  params: ReadCachedArtifactParams<T>
): Promise<Artifact<T> | undefined> {
  if (!ctx.persistentCache) return undefined;
  const diskHit = await readPersistedArtifact({
    cache: ctx.persistentCache,
    capability: params.capability,
    cacheKey: params.persistentKey,
    codec: params.codec,
    metrics: ctx.metrics,
    errorCollector: ctx.errorCollector,
  });
  if (!diskHit) return undefined;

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

export async function tryReadCachedArtifact<T>(
  ctx: ArtifactCacheLookupContext,
  params: ReadCachedArtifactParams<T>
): Promise<Artifact<T> | undefined> {
  const memHit = await tryReadMemoryCache(ctx, params);
  if (memHit) return memHit;
  return tryReadPersistentCache(ctx, params);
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

export interface ComputeFreshArtifactParams<T> {
  readonly workspaceRoot: string;
  readonly defaultProjectId: string;
  readonly capability: CapabilityToken<T>;
  readonly provider: ArtifactProvider<T>;
  readonly localKey: string;
  readonly subject: NormalizedArtifactSubject;
  readonly depValues: Map<string, unknown>;
  readonly depKeys: readonly string[];
  readonly depHashes: readonly string[];
  readonly startMs: number;
}

export async function computeAndRememberFreshArtifact<T>(
  ctx: ArtifactCacheLookupContext,
  params: ComputeFreshArtifactParams<T>
): Promise<{ readonly artifact: Artifact<T>; readonly contentHash: string; readonly value: T }> {
  const value = await params.provider.compute({
    workspaceRoot: params.workspaceRoot,
    projectId: params.subject.projectId ?? params.defaultProjectId,
    ...(params.subject.filePath !== undefined ? { filePath: params.subject.filePath } : {}),
    dependencies: createCapabilityReader(params.depValues),
  });
  const contentHash = deriveArtifactContentHash({
    capabilityKey: serializeCapabilityKey(params.provider.provides),
    subjectKey: params.subject.subjectKey,
    value,
    dependencyHashes: params.depHashes,
  });
  const artifact = freezeArtifactEnvelope({
    key: params.localKey,
    provider: params.provider,
    subject: params.subject.subjectKey,
    contentHash,
    value,
    dependencies: params.depKeys,
    source: 'computed',
  });
  ctx.metrics.recordMiss(params.capability.id, performance.now() - params.startMs);
  ctx.recordDependencies(params.localKey, params.depKeys);
  ctx.rememberArtifact(params.localKey, artifact);
  return { artifact, contentHash, value };
}

export interface ResolveOrComputeCachedParams<T> extends ComputeFreshArtifactParams<T> {
  readonly namespace: PersistentKeyNamespace;
  readonly codec?: ArtifactCacheCodec<unknown>;
}

export async function readOrComputePersistedArtifact<T>(
  ctx: ArtifactCacheLookupContext,
  params: ResolveOrComputeCachedParams<T>
): Promise<Artifact<T>> {
  const persistentKey =
    params.codec && params.depHashes.length > 0
      ? buildPersistentArtifactKey({
          namespace: params.namespace,
          provider: params.provider,
          subjectKey: params.subject.subjectKey,
          depHashes: params.depHashes,
        })
      : undefined;

  if (persistentKey && params.codec) {
    const cached = await tryReadCachedArtifact(ctx, {
      ...params,
      persistentKey,
      subjectKey: params.subject.subjectKey,
      codec: params.codec,
    });
    if (cached) return cached;
  }

  const fresh = await computeAndRememberFreshArtifact(ctx, params);
  if (persistentKey && params.codec) {
    await persistComputedArtifact(ctx, {
      ...fresh,
      capability: params.capability,
      persistentKey,
      codec: params.codec,
    });
  }
  return fresh.artifact;
}
