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
  readPersistedArtifact,
  writePersistedArtifact,
  type ArtifactCacheCodec,
  type PersistedArtifactEnvelope,
} from './artifact-persistence.js';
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

    const work = (async (): Promise<Artifact<T>> => {
      const start = performance.now();
      const depValues = new Map<string, unknown>();
      const depKeys: string[] = [];
      const depHashes: string[] = [];

      for (const dep of provider.dependsOn) {
        if (!providersById.has(dep.token.id)) {
          if (dep.optional) continue;
          throw new Error(`Missing required dependency "${dep.token.id}" for provider "${capability.id}".`);
        }
        const depArtifact = await resolveArtifactInternal(dep.token, normalizedSubject, nextStack);
        depValues.set(dep.token.id, depArtifact.value);
        depKeys.push(depArtifact.key);
        depHashes.push(depArtifact.contentHash);
      }

      const codec = options.codecs?.get(capability.id);
      const persistentKey =
        codec && depHashes.length > 0
          ? buildPersistentArtifactKey(options, provider, normalizedSubject.subjectKey, depHashes)
          : undefined;

      if (persistentKey && options.memoryCache) {
        const memHit = (await options.memoryCache.get(persistentKey)) as Artifact<T> | undefined;
        if (memHit) {
          metrics.recordMemoryHit(capability.id);
          dependencyTracker.record(localKey, depKeys);
          const restored = freezeArtifactEnvelope({
            key: localKey,
            provider,
            subject: normalizedSubject.subjectKey,
            contentHash: memHit.contentHash,
            value: memHit.value,
            dependencies: depKeys,
            source: 'memory',
          });
          if (!disposed) artifacts.set(localKey, restored);
          return restored;
        }
      }

      if (persistentKey && codec && options.persistentCache) {
        const diskHit = await readPersistedArtifact({
          cache: options.persistentCache,
          capability,
          cacheKey: persistentKey,
          codec,
          metrics,
          errorCollector: options.errorCollector,
        });
        if (diskHit) {
          metrics.recordDiskHit(capability.id, performance.now() - start);
          dependencyTracker.record(localKey, depKeys);
          const restored = freezeArtifactEnvelope({
            key: localKey,
            provider,
            subject: normalizedSubject.subjectKey,
            contentHash: diskHit.contentHash,
            value: diskHit.value,
            dependencies: depKeys,
            source: 'disk',
          });
          if (!disposed) artifacts.set(localKey, restored);
          await options.memoryCache?.set(persistentKey, restored);
          return restored;
        }
      }

      const value = await provider.compute({
        workspaceRoot: options.workspaceRoot,
        projectId: normalizedSubject.projectId ?? options.projectId,
        ...(normalizedSubject.filePath !== undefined ? { filePath: normalizedSubject.filePath } : {}),
        dependencies: createCapabilityReader(depValues),
      });

      const contentHash = deriveArtifactContentHash(
        serializeCapabilityKey(provider.provides),
        normalizedSubject.subjectKey,
        value,
        depHashes
      );

      const artifact = freezeArtifactEnvelope({
        key: localKey,
        provider,
        subject: normalizedSubject.subjectKey,
        contentHash,
        value,
        dependencies: depKeys,
        source: 'computed',
      });

      metrics.recordMiss(capability.id, performance.now() - start);
      dependencyTracker.record(localKey, depKeys);
      if (!disposed) artifacts.set(localKey, artifact);

      if (persistentKey && codec) {
        await options.memoryCache?.set(persistentKey, artifact);
        if (options.persistentCache) {
          await writePersistedArtifact({
            cache: options.persistentCache,
            capability,
            cacheKey: persistentKey,
            contentHash,
            value,
            codec,
          });
        }
      }

      return artifact;
    })().finally(() => {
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
