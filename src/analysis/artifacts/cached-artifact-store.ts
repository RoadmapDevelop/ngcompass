/**
 * @fileoverview CachedArtifactStore layering L1 memory and L2 persistent CachePort
 * behind AnalysisArtifactStore with versioned keys and corruption recovery (ARC-24).
 */
import {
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
  normalizeArtifactSubject,
  type NormalizedArtifactSubject,
} from './artifact-key.js';
import {
  createArtifactMetricsCollector,
  type ArtifactMetricsCollector,
} from './artifact-metrics.js';
import {
  type ArtifactCacheCodec,
  type PersistedArtifactEnvelope,
} from './artifact-persistence.js';
import {
  readOrComputePersistedArtifact,
  type ArtifactCacheLookupContext,
} from './cached-artifact-lookup.js';
import {
  createArtifactDependencyTracker,
  type ArtifactDependencyTracker,
} from './dependency-tracker.js';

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

interface CachedStoreState {
  readonly options: CreateCachedArtifactStoreOptions;
  readonly namespace: string;
  readonly providersById: ReadonlyMap<string, ArtifactProvider<unknown>>;
  readonly artifacts: Map<string, Artifact<unknown>>;
  readonly inFlight: Map<string, Promise<Artifact<unknown>>>;
  readonly dependencyTracker: ArtifactDependencyTracker;
  readonly metrics: ArtifactMetricsCollector;
  readonly lookupContext: ArtifactCacheLookupContext;
  disposed: boolean;
}

interface CachedComputeRequest<T> {
  readonly capability: CapabilityToken<T>;
  readonly provider: ArtifactProvider<T>;
  readonly localKey: string;
  readonly subject: NormalizedArtifactSubject;
  readonly nextStack: ReadonlySet<string>;
}

function createCachedStoreState(
  options: CreateCachedArtifactStoreOptions
): CachedStoreState {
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
  const dependencyTracker = createArtifactDependencyTracker();
  const metrics = options.metrics ?? createArtifactMetricsCollector();
  const state: CachedStoreState = {
    options,
    namespace,
    providersById,
    artifacts,
    inFlight: new Map<string, Promise<Artifact<unknown>>>(),
    dependencyTracker,
    metrics,
    disposed: false,
    lookupContext: {
      memoryCache: options.memoryCache,
      persistentCache: options.persistentCache,
      metrics,
      errorCollector: options.errorCollector,
      recordDependencies: (localKey, depKeys) =>
        dependencyTracker.record(localKey, depKeys),
      rememberArtifact: (localKey, artifact) => {
        if (!state.disposed) artifacts.set(localKey, artifact);
      },
    },
  };
  return state;
}

function resolveCachedProvider<T>(
  state: CachedStoreState,
  cap: CapabilityToken<T>
): ArtifactProvider<T> {
  const provider = state.providersById.get(cap.id);
  if (!provider) {
    throw new Error(
      `No ArtifactProvider registered for capability "${serializeCapabilityKey(cap)}".`
    );
  }
  return provider as ArtifactProvider<T>;
}

async function resolveCachedDependencies(
  state: CachedStoreState,
  req: {
    readonly provider: ArtifactProvider<unknown>;
    readonly subject: NormalizedArtifactSubject;
    readonly nextStack: ReadonlySet<string>;
  }
): Promise<{
  readonly depValues: Map<string, unknown>;
  readonly depKeys: string[];
  readonly depHashes: string[];
}> {
  const depValues = new Map<string, unknown>();
  const depKeys: string[] = [];
  const depHashes: string[] = [];

  for (const dep of req.provider.dependsOn) {
    if (!state.providersById.has(dep.token.id) && dep.optional) continue;
    if (!state.providersById.has(dep.token.id)) {
      throw new Error(
        `Missing required dependency "${dep.token.id}" for provider "${req.provider.provides.id}".`
      );
    }
    const depArtifact = await resolveCachedArtifact(state, {
      capability: dep.token,
      subject: req.subject,
      stack: req.nextStack,
    });
    depValues.set(dep.token.id, depArtifact.value);
    depKeys.push(depArtifact.key);
    depHashes.push(depArtifact.contentHash);
  }

  return { depValues, depKeys, depHashes };
}

async function computeAndPersistArtifact<T>(
  state: CachedStoreState,
  req: CachedComputeRequest<T>
): Promise<Artifact<T>> {
  const startMs = performance.now();
  const { depValues, depKeys, depHashes } = await resolveCachedDependencies(state, req);
  return readOrComputePersistedArtifact(state.lookupContext, {
    namespace: state.options,
    workspaceRoot: state.options.workspaceRoot,
    defaultProjectId: state.options.projectId,
    capability: req.capability,
    provider: req.provider,
    localKey: req.localKey,
    subject: req.subject,
    depValues,
    depKeys,
    depHashes,
    startMs,
    codec: state.options.codecs?.get(req.capability.id),
  });
}

function findExistingOrPendingCached<T>(
  state: CachedStoreState,
  capabilityId: string,
  localKey: string
): Promise<Artifact<T>> | undefined {
  const existing = state.artifacts.get(localKey);
  if (existing) {
    state.metrics.recordMemoryHit(capabilityId);
    return Promise.resolve(existing as Artifact<T>);
  }
  const pending = state.inFlight.get(localKey);
  if (pending) {
    state.metrics.recordCoalescedWait(capabilityId);
    return pending as Promise<Artifact<T>>;
  }
  return undefined;
}

function resolveCachedArtifact<T>(
  state: CachedStoreState,
  req: {
    readonly capability: CapabilityToken<T>;
    readonly subject: NormalizedArtifactSubject;
    readonly stack: ReadonlySet<string>;
  }
): Promise<Artifact<T>> {
  if (state.disposed) {
    throw new Error('Cannot access CachedArtifactStore after dispose().');
  }
  const provider = resolveCachedProvider(state, req.capability);
  const localKey = buildArtifactKey(provider, state.namespace, req.subject);
  const cachedOrPending = findExistingOrPendingCached<T>(state, req.capability.id, localKey);
  if (cachedOrPending) return cachedOrPending;
  if (req.stack.has(localKey)) {
    return Promise.reject(
      new Error(`Circular ArtifactProvider dependency detected while resolving "${req.capability.id}".`)
    );
  }

  const nextStack = new Set(req.stack);
  nextStack.add(localKey);
  const work = computeAndPersistArtifact(state, {
    capability: req.capability,
    provider,
    localKey,
    subject: req.subject,
    nextStack,
  }).finally(() => {
    state.inFlight.delete(localKey);
  });
  state.inFlight.set(localKey, work);
  return work;
}

function disposeCachedStore(state: CachedStoreState): void {
  if (state.disposed) return;
  if (state.options.debug) state.metrics.emitDebugSummary(state.namespace);
  state.disposed = true;
  state.artifacts.clear();
  state.inFlight.clear();
  state.dependencyTracker.clear();
}

/**
 * Creates an AnalysisArtifactStore transparently backed by run-local deduplication,
 * optional L1 memory CachePort, and optional L2 persistent disk CachePort.
 */
export function createCachedArtifactStore(
  options: CreateCachedArtifactStoreOptions
): AnalysisArtifactStore {
  const state = createCachedStoreState(options);
  const dispose = (): void => disposeCachedStore(state);
  options.session?.registerDisposer(dispose);

  return {
    async get<T>(cap: CapabilityToken<T>, subject?: ArtifactSubject): Promise<T> {
      const artifact = await resolveCachedArtifact(state, {
        capability: cap,
        subject: normalizeArtifactSubject(subject, options.projectId),
        stack: new Set(),
      });
      return artifact.value;
    },
    getArtifact<T>(cap: CapabilityToken<T>, subject?: ArtifactSubject): Promise<Artifact<T>> {
      return resolveCachedArtifact(state, {
        capability: cap,
        subject: normalizeArtifactSubject(subject, options.projectId),
        stack: new Set(),
      });
    },
    has(cap: CapabilityToken<unknown>, subject?: ArtifactSubject): boolean {
      if (state.disposed) return false;
      const provider = state.providersById.get(cap.id);
      if (!provider) return false;
      return state.artifacts.has(
        buildArtifactKey(provider, state.namespace, normalizeArtifactSubject(subject, options.projectId))
      );
    },
    getDependencies: (key: string) => state.dependencyTracker.getDirect(key),
    getTransitiveDependencies: (key: string) => state.dependencyTracker.getTransitive(key),
    getMetrics: (): ArtifactMetricsSnapshot => state.metrics.snapshot(),
    dispose,
  };
}
