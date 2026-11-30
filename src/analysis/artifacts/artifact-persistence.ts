/**
 * @fileoverview Persisted artifact envelope validation, serialization, and
 * corruption recovery over CachePort (ARC-24).
 */
import {
  createInfrastructureError,
  debug,
  type Artifact,
  type ArtifactProvider,
  type ArtifactSource,
  type CachePort,
  type CapabilityToken,
  type InfrastructureErrorCollector,
} from '../../core/index.js';
import {
  ARTIFACT_CACHE_SCHEMA_VERSION,
  buildVersionedArtifactCacheKey,
} from './artifact-cache-key.js';
import type { ArtifactMetricsCollector } from './artifact-metrics.js';

export interface PersistentKeyNamespace {
  readonly frameworkAdapterId: string;
  readonly frameworkAdapterVersion: string;
  readonly parserVersion: string;
  readonly projectId: string;
  readonly projectConfigHash: string;
}

export interface BuildPersistentArtifactKeyInput {
  readonly namespace: PersistentKeyNamespace;
  readonly provider: ArtifactProvider<unknown>;
  readonly subjectKey: string;
  readonly depHashes: readonly string[];
}

export function buildPersistentArtifactKey(
  input: BuildPersistentArtifactKeyInput
): string {
  const { namespace: ns, provider, subjectKey, depHashes } = input;
  return buildVersionedArtifactCacheKey({
    frameworkAdapterId: ns.frameworkAdapterId,
    frameworkAdapterVersion: ns.frameworkAdapterVersion,
    parserVersion: ns.parserVersion,
    projectId: ns.projectId,
    projectConfigHash: ns.projectConfigHash,
    capabilityId: provider.provides.id,
    capabilityVersion: provider.provides.version,
    providerCacheVersion: provider.cacheVersion,
    subject: subjectKey,
    contentHash: depHashes.join(':'),
    dependencyHashes: depHashes,
  });
}

export function freezeArtifactEnvelope<T>(params: {
  readonly key: string;
  readonly provider: ArtifactProvider<T>;
  readonly subject: string;
  readonly contentHash: string;
  readonly value: T;
  readonly dependencies: readonly string[];
  readonly source: ArtifactSource;
}): Artifact<T> {
  return Object.freeze({
    key: params.key,
    capabilityId: params.provider.provides.id,
    capabilityVersion: params.provider.provides.version,
    scope: params.provider.scope,
    subject: params.subject,
    contentHash: params.contentHash,
    value: params.value,
    dependencies: Object.freeze([...params.dependencies]),
    createdAt: Date.now(),
    source: params.source,
  });
}

export interface ArtifactCacheCodec<T = unknown> {
  readonly serialize: (value: T) => unknown;
  readonly deserialize: (payload: unknown) => T;
}

export interface PersistedArtifactEnvelope {
  readonly schemaVersion: string;
  readonly capabilityId: string;
  readonly capabilityVersion: string;
  readonly contentHash: string;
  readonly payload: unknown;
}

export interface PersistentReadResult<T> {
  readonly value: T;
  readonly contentHash: string;
}

function isPersistedEnvelope(value: unknown): value is PersistedArtifactEnvelope {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PersistedArtifactEnvelope>;
  return (
    candidate.schemaVersion === ARTIFACT_CACHE_SCHEMA_VERSION &&
    typeof candidate.capabilityId === 'string' &&
    typeof candidate.capabilityVersion === 'string' &&
    typeof candidate.contentHash === 'string' &&
    'payload' in candidate
  );
}

export interface ReadPersistedArtifactParams<T> {
  readonly cache: CachePort<unknown>;
  readonly capability: CapabilityToken<T>;
  readonly cacheKey: string;
  readonly codec: ArtifactCacheCodec<unknown>;
  readonly metrics: ArtifactMetricsCollector;
  readonly errorCollector?: InfrastructureErrorCollector;
}

async function handleCorruptedArtifactEntry<T>(
  params: ReadPersistedArtifactParams<T>,
  err: unknown
): Promise<void> {
  const { cache, capability, cacheKey, metrics, errorCollector } = params;
  metrics.recordCorruption(capability.id);
  const cause = err instanceof Error ? err.message : String(err);
  debug(
    'cache',
    `Corrupted artifact cache entry for ${capability.id} (${cacheKey}): ${cause}`
  );
  errorCollector?.record(
    createInfrastructureError('CacheCorruption', {
      cause,
      phase: 'engine',
      recoverable: true,
      details: { capabilityId: capability.id, cacheKey },
    })
  );
  try {
    await cache.delete(cacheKey);
  } catch {
    // Best-effort cleanup of corrupted entry.
  }
}

/**
 * Reads and validates a persisted artifact envelope from CachePort.
 * On corruption or schema mismatch, evicts the entry, records a recoverable
 * CacheCorruption error, and returns undefined so callers rebuild cleanly.
 */
export async function readPersistedArtifact<T>(
  params: ReadPersistedArtifactParams<T>
): Promise<PersistentReadResult<T> | undefined> {
  const raw = await params.cache.get(params.cacheKey);
  if (raw === undefined) return undefined;

  try {
    if (
      !isPersistedEnvelope(raw) ||
      raw.capabilityId !== params.capability.id ||
      raw.capabilityVersion !== params.capability.version
    ) {
      throw new Error('Invalid or incompatible persisted artifact envelope');
    }
    const value = params.codec.deserialize(raw.payload) as T;
    return { value, contentHash: raw.contentHash };
  } catch (err) {
    await handleCorruptedArtifactEntry(params, err);
    return undefined;
  }
}

export async function writePersistedArtifact<T>(params: {
  readonly cache: CachePort<unknown>;
  readonly capability: CapabilityToken<T>;
  readonly cacheKey: string;
  readonly contentHash: string;
  readonly value: T;
  readonly codec: ArtifactCacheCodec<unknown>;
}): Promise<void> {
  const { cache, capability, cacheKey, contentHash, value, codec } = params;
  const envelope: PersistedArtifactEnvelope = {
    schemaVersion: ARTIFACT_CACHE_SCHEMA_VERSION,
    capabilityId: capability.id,
    capabilityVersion: capability.version,
    contentHash,
    payload: codec.serialize(value),
  };
  await cache.set(cacheKey, envelope);
}
