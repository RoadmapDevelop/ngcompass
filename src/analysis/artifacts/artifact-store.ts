/**
 * @fileoverview Core AnalysisArtifactStore runtime with lazy materialization,
 * concurrent in-flight coalescing, dependency tracking, and session disposal (ARC-22).
 */
import {
  createCapabilityReader,
  serializeCapabilityKey,
  type AnalysisArtifactStore,
  type Artifact,
  type ArtifactMetricsSnapshot,
  type ArtifactProvider,
  type ArtifactSubject,
  type CapabilityToken,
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
  createArtifactDependencyTracker,
  type ArtifactDependencyTracker,
} from './dependency-tracker.js';
import { freezeArtifactEnvelope } from './artifact-persistence.js';

export interface CreateAnalysisArtifactStoreOptions {
  readonly workspaceRoot: string;
  readonly projectId?: string;
  readonly cacheNamespace?: string;
  readonly providers: readonly ArtifactProvider<unknown>[];
  readonly session?: AnalysisSession;
  readonly metrics?: ArtifactMetricsCollector;
  readonly debug?: boolean;
}

interface ArtifactStoreState {
  readonly options: CreateAnalysisArtifactStoreOptions;
  readonly namespace: string;
  readonly providersById: ReadonlyMap<string, ArtifactProvider<unknown>>;
  readonly artifacts: Map<string, Artifact<unknown>>;
  readonly inFlight: Map<string, Promise<Artifact<unknown>>>;
  readonly dependencyTracker: ArtifactDependencyTracker;
  readonly metrics: ArtifactMetricsCollector;
  disposed: boolean;
}

interface MaterializeRequest<T> {
  readonly capability: CapabilityToken<T>;
  readonly provider: ArtifactProvider<T>;
  readonly key: string;
  readonly subject: NormalizedArtifactSubject;
  readonly nextStack: ReadonlySet<string>;
}

function createArtifactStoreState(
  options: CreateAnalysisArtifactStoreOptions
): ArtifactStoreState {
  const namespace = options.cacheNamespace ?? options.projectId ?? 'default';
  const providersById = new Map<string, ArtifactProvider<unknown>>();
  for (const provider of options.providers) {
    providersById.set(provider.provides.id, provider);
  }
  const artifacts = options.session
    ? options.session.getOrCreateCache<string, Artifact<unknown>>(
        `analysis-artifact-store:${namespace}`
      )
    : new Map<string, Artifact<unknown>>();
  return {
    options,
    namespace,
    providersById,
    artifacts,
    inFlight: new Map<string, Promise<Artifact<unknown>>>(),
    dependencyTracker: createArtifactDependencyTracker(),
    metrics: options.metrics ?? createArtifactMetricsCollector(),
    disposed: false,
  };
}

function resolveRegisteredProvider<T>(
  state: ArtifactStoreState,
  capability: CapabilityToken<T>
): ArtifactProvider<T> {
  const provider = state.providersById.get(capability.id);
  if (!provider) {
    throw new Error(
      `No ArtifactProvider registered for capability "${serializeCapabilityKey(capability)}".`
    );
  }
  return provider as ArtifactProvider<T>;
}

async function resolveProviderDependencies(
  state: ArtifactStoreState,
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
    const depArtifact = await resolveArtifactInternal(state, {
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

const EMPTY_RESOLVED_DEPS = {
  depValues: new Map<string, unknown>(),
  depKeys: [] as readonly string[],
  depHashes: [] as readonly string[],
};

async function materializeArtifact<T>(
  state: ArtifactStoreState,
  req: MaterializeRequest<T>
): Promise<Artifact<T>> {
  const start = performance.now();
  const { depValues, depKeys, depHashes } =
    req.provider.dependsOn.length > 0
      ? await resolveProviderDependencies(state, req)
      : EMPTY_RESOLVED_DEPS;
  const value = await req.provider.compute({
    workspaceRoot: state.options.workspaceRoot,
    ...(req.subject.projectId !== undefined ? { projectId: req.subject.projectId } : {}),
    ...(req.subject.filePath !== undefined ? { filePath: req.subject.filePath } : {}),
    dependencies: createCapabilityReader(depValues),
  });
  const contentHash = deriveArtifactContentHash({
    capabilityKey: serializeCapabilityKey(req.provider.provides),
    subjectKey: req.subject.subjectKey,
    value,
    dependencyHashes: depHashes,
  });
  const artifact = freezeArtifactEnvelope({
    key: req.key,
    provider: req.provider,
    subject: req.subject.subjectKey,
    contentHash,
    value,
    dependencies: depKeys,
    source: 'computed',
  });
  state.metrics.recordMiss(req.capability.id, performance.now() - start);
  state.dependencyTracker.record(req.key, depKeys);
  if (!state.disposed) state.artifacts.set(req.key, artifact);
  return artifact;
}

function findExistingOrPending<T>(
  state: ArtifactStoreState,
  capabilityId: string,
  key: string
): Promise<Artifact<T>> | undefined {
  const existing = state.artifacts.get(key);
  if (existing) {
    state.metrics.recordMemoryHit(capabilityId);
    return Promise.resolve(existing as Artifact<T>);
  }
  const pending = state.inFlight.get(key);
  if (pending) {
    state.metrics.recordCoalescedWait(capabilityId);
    return pending as Promise<Artifact<T>>;
  }
  return undefined;
}

function resolveArtifactInternal<T>(
  state: ArtifactStoreState,
  req: {
    readonly capability: CapabilityToken<T>;
    readonly subject: NormalizedArtifactSubject;
    readonly stack: ReadonlySet<string>;
  }
): Promise<Artifact<T>> {
  if (state.disposed) {
    throw new Error('Cannot access AnalysisArtifactStore after dispose().');
  }
  const provider = resolveRegisteredProvider(state, req.capability);
  const key = buildArtifactKey(provider, state.namespace, req.subject);
  const cachedOrPending = findExistingOrPending<T>(state, req.capability.id, key);
  if (cachedOrPending) return cachedOrPending;
  if (req.stack.has(key)) {
    return Promise.reject(
      new Error(`Circular ArtifactProvider dependency detected while resolving "${req.capability.id}".`)
    );
  }

  const nextStack = new Set(req.stack);
  nextStack.add(key);
  const work = materializeArtifact(state, {
    capability: req.capability,
    provider,
    key,
    subject: req.subject,
    nextStack,
  }).finally(() => {
    state.inFlight.delete(key);
  });
  state.inFlight.set(key, work);
  return work;
}

function hasCachedArtifact(
  state: ArtifactStoreState,
  capability: CapabilityToken<unknown>,
  subject?: ArtifactSubject
): boolean {
  if (state.disposed) return false;
  const provider = state.providersById.get(capability.id);
  if (!provider) return false;
  const key = buildArtifactKey(
    provider,
    state.namespace,
    normalizeArtifactSubject(subject, state.options.projectId)
  );
  return state.artifacts.has(key);
}

function disposeArtifactStore(state: ArtifactStoreState): void {
  if (state.disposed) return;
  if (state.options.debug) {
    state.metrics.emitDebugSummary(state.namespace);
  }
  state.disposed = true;
  state.artifacts.clear();
  state.inFlight.clear();
  state.dependencyTracker.clear();
}

/**
 * Creates a run-local AnalysisArtifactStore with lazy on-demand computation,
 * concurrent in-flight deduplication, transitive dependency tracking, and disposal.
 */
export function createAnalysisArtifactStore(
  options: CreateAnalysisArtifactStoreOptions
): AnalysisArtifactStore {
  const state = createArtifactStoreState(options);
  const dispose = (): void => disposeArtifactStore(state);
  options.session?.registerDisposer(dispose);

  return {
    async get<T>(capability: CapabilityToken<T>, subject?: ArtifactSubject): Promise<T> {
      const artifact = await resolveArtifactInternal(state, {
        capability,
        subject: normalizeArtifactSubject(subject, options.projectId),
        stack: new Set(),
      });
      return artifact.value;
    },
    getArtifact<T>(capability: CapabilityToken<T>, subject?: ArtifactSubject): Promise<Artifact<T>> {
      return resolveArtifactInternal(state, {
        capability,
        subject: normalizeArtifactSubject(subject, options.projectId),
        stack: new Set(),
      });
    },
    has: (capability, subject) => hasCachedArtifact(state, capability, subject),
    getDependencies: (artifactKey) => state.dependencyTracker.getDirect(artifactKey),
    getTransitiveDependencies: (artifactKey) =>
      state.dependencyTracker.getTransitive(artifactKey),
    getMetrics: (): ArtifactMetricsSnapshot => state.metrics.snapshot(),
    dispose,
  };
}
