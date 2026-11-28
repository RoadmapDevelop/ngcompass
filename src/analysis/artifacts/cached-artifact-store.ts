/**
 * @fileoverview CachedArtifactStore layering L1 memory and L2 persistent CachePort
 * behind AnalysisArtifactStore with versioned keys and corruption recovery (ARC-24).
 */
import {
  createCapabilityReader,
  serializeCapabilityKey,
  type AnalysisArtifactStore,
  type Artifact,
  type ArtifactMetricsSnapshot,
  type ArtifactProvider,
  type ArtifactSubject,
  type CachePort,
  type CapabilityToken,
  type InfrastructureErrorCollector,
} from '../../core/index.js';
import type { AnalysisSession } from '../models/index.js';
import {
  buildArtifactKey,
  deriveArtifactContentHash,
  normalizeArtifactSubject,
  type NormalizedArtifactSubject,
} from './artifact-key.js';
import {
  createArtifactMetricsCollector,
  type ArtifactMetricsCollector,
} from './artifact-metrics.js';
import {
  buildPersistentArtifactKey,
  freezeArtifactEnvelope,
  type ArtifactCacheCodec,
  type PersistedArtifactEnvelope,
} from './artifact-persistence.js';
import {
  persistComputedArtifact,
  tryReadCachedArtifact,
  type ArtifactCacheLookupContext,
} from './cached-artifact-lookup.js';
import { createArtifactDependencyTracker } from './dependency-tracker.js';

export type { ArtifactCacheCodec, PersistedArtifactEnvelope };

export interface CreateCachedArtifactStoreOptions {
  readonly workspaceRoot: string;
  readonly projectId: string;
  readonly projectConfigHash: string;
  readonly frameworkAdapterId: string;
  readonly frameworkAdapterVersion: string;
  readonly parserVersion: string;
  readonly providers: readonly ArtifactProvider<unknown>[];
  readonly session?: AnalysisSession;
  readonly memoryCache?: CachePort<unknown>;
  readonly persistentCache?: CachePort<unknown>;
  readonly codecs?: ReadonlyMap<string, ArtifactCacheCodec<unknown>>;
  readonly errorCollector?: InfrastructureErrorCollector;
  readonly metrics?: ArtifactMetricsCollector;
  readonly debug?: boolean;
}

/**
 * Creates an AnalysisArtifactStore transparently backed by run-local deduplication,
 * optional L1 memory CachePort, and optional L2 persistent disk CachePort.
 */
export function createCachedArtifactStore(
  options: CreateCachedArtifactStoreOptions
): AnalysisArtifactStore {
  const namespace = `${options.frameworkAdapterId}:${options.projectId}:${options.projectConfigHash}`;
  const providersById = new Map<string, ArtifactProvider<unknown>>();
  for (const provider of options.providers) {
    providersById.set(provider.provides.id, provider);
  }

  const artifacts = options.session
    ? options.session.getOrCreateCache<string, Artifact<unknown>>(
        `cached-artifact-store:${namespace}`
      )
    : new Map<string, Artifact<unknown>>();
  const inFlight = new Map<string, Promise<Artifact<unknown>>>();
  const dependencyTracker = createArtifactDependencyTracker();
  const metrics = options.metrics ?? createArtifactMetricsCollector();
  let disposed = false;

  const assertNotDisposed = (): void => {
    if (disposed) {
      throw new Error('Cannot access CachedArtifactStore after dispose().');
    }
  };

  const resolveProvider = <T>(cap: CapabilityToken<T>): ArtifactProvider<T> => {
    const provider = providersById.get(cap.id);
    if (!provider) {
      throw new Error(`No ArtifactProvider registered for capability "${serializeCapabilityKey(cap)}".`);
    }
    return provider as ArtifactProvider<T>;
  };

  const resolveProviderDependencies = async (
    provider: ArtifactProvider<unknown>,
    normalizedSubject: NormalizedArtifactSubject,
    nextStack: ReadonlySet<string>
  ): Promise<{
    depValues: Map<string, unknown>;
    depKeys: string[];
    depHashes: string[];
  }> => {
    const depValues = new Map<string, unknown>();
    const depKeys: string[] = [];
    const depHashes: string[] = [];

    for (const dep of provider.dependsOn) {
      if (!providersById.has(dep.token.id)) {
        if (dep.optional) continue;
        throw new Error(`Missing required dependency "${dep.token.id}" for provider "${provider.provides.id}".`);
      }
      const depArtifact = await resolveArtifactInternal(dep.token, normalizedSubject, nextStack);
      depValues.set(dep.token.id, depArtifact.value);
      depKeys.push(depArtifact.key);
      depHashes.push(depArtifact.contentHash);
    }

    return { depValues, depKeys, depHashes };
  };

  const lookupContext: ArtifactCacheLookupContext = {
    memoryCache: options.memoryCache,
    persistentCache: options.persistentCache,
    metrics,
    errorCollector: options.errorCollector,
    recordDependencies: (localKey, depKeys) =>
      dependencyTracker.record(localKey, depKeys),
    rememberArtifact: (localKey, artifact) => {
      if (!disposed) artifacts.set(localKey, artifact);
    },
  };

  const computeAndPersistArtifact = async <T>(params: {
    capability: CapabilityToken<T>;
    provider: ArtifactProvider<T>;
    localKey: string;
    normalizedSubject: NormalizedArtifactSubject;
    nextStack: ReadonlySet<string>;
  }): Promise<Artifact<T>> => {
    const start = performance.now();
    const { depValues, depKeys, depHashes } = await resolveProviderDependencies(
      params.provider,
      params.normalizedSubject,
      params.nextStack
    );
    const codec = options.codecs?.get(params.capability.id);
    const persistentKey =
      codec && depHashes.length > 0
        ? buildPersistentArtifactKey(
            options,
            params.provider,
            params.normalizedSubject.subjectKey,
            depHashes
          )
        : undefined;

    if (persistentKey && codec) {
      const cached = await tryReadCachedArtifact(lookupContext, {
        capability: params.capability,
        provider: params.provider,
        localKey: params.localKey,
        persistentKey,
        subjectKey: params.normalizedSubject.subjectKey,
        depKeys,
        codec,
        startMs: start,
      });
      if (cached) return cached;
    }

    const value = await params.provider.compute({
      workspaceRoot: options.workspaceRoot,
      projectId: params.normalizedSubject.projectId ?? options.projectId,
      ...(params.normalizedSubject.filePath !== undefined
        ? { filePath: params.normalizedSubject.filePath }
        : {}),
      dependencies: createCapabilityReader(depValues),
    });

    const contentHash = deriveArtifactContentHash(
      serializeCapabilityKey(params.provider.provides),
      params.normalizedSubject.subjectKey,
      value,
      depHashes
    );
    const artifact = freezeArtifactEnvelope({
      key: params.localKey,
      provider: params.provider,
      subject: params.normalizedSubject.subjectKey,
      contentHash,
      value,
      dependencies: depKeys,
      source: 'computed',
    });

    metrics.recordMiss(params.capability.id, performance.now() - start);
    dependencyTracker.record(params.localKey, depKeys);
    if (!disposed) artifacts.set(params.localKey, artifact);

    if (persistentKey && codec) {
      await persistComputedArtifact(lookupContext, {
        capability: params.capability,
        persistentKey,
        contentHash,
        value,
        artifact,
        codec,
      });
    }

    return artifact;
  };

  const resolveArtifactInternal = <T>(
    capability: CapabilityToken<T>,
    normalizedSubject: NormalizedArtifactSubject,
    stack: ReadonlySet<string>
  ): Promise<Artifact<T>> => {
    assertNotDisposed();
    const provider = resolveProvider(capability);
    const localKey = buildArtifactKey(provider, namespace, normalizedSubject);

    const existing = artifacts.get(localKey);
    if (existing) {
      metrics.recordMemoryHit(capability.id);
      return Promise.resolve(existing as Artifact<T>);
    }

    if (stack.has(localKey)) {
      return Promise.reject(new Error(`Circular ArtifactProvider dependency detected while resolving "${capability.id}".`));
    }

    const pending = inFlight.get(localKey);
    if (pending) {
      metrics.recordCoalescedWait(capability.id);
      return pending as Promise<Artifact<T>>;
    }

    const nextStack = new Set(stack);
    nextStack.add(localKey);

    const work = computeAndPersistArtifact({
      capability,
      provider,
      localKey,
      normalizedSubject,
      nextStack,
    }).finally(() => {
      inFlight.delete(localKey);
    });

    inFlight.set(localKey, work);
    return work;
  };

  const dispose = (): void => {
    if (disposed) return;
    if (options.debug) metrics.emitDebugSummary(namespace);
    disposed = true;
    artifacts.clear();
    inFlight.clear();
    dependencyTracker.clear();
  };

  options.session?.registerDisposer(dispose);

  return {
    async get<T>(cap: CapabilityToken<T>, subject?: ArtifactSubject): Promise<T> {
      const artifact = await resolveArtifactInternal(
        cap,
        normalizeArtifactSubject(subject, options.projectId),
        new Set()
      );
      return artifact.value;
    },
    getArtifact<T>(cap: CapabilityToken<T>, subject?: ArtifactSubject): Promise<Artifact<T>> {
      return resolveArtifactInternal(
        cap,
        normalizeArtifactSubject(subject, options.projectId),
        new Set()
      );
    },
    has(cap: CapabilityToken<unknown>, subject?: ArtifactSubject): boolean {
      if (disposed) return false;
      const provider = providersById.get(cap.id);
      if (!provider) return false;
      return artifacts.has(
        buildArtifactKey(provider, namespace, normalizeArtifactSubject(subject, options.projectId))
      );
    },
    getDependencies: (key: string) => dependencyTracker.getDirect(key),
    getTransitiveDependencies: (key: string) => dependencyTracker.getTransitive(key),
    getMetrics: (): ArtifactMetricsSnapshot => metrics.snapshot(),
    dispose,
  };
}
