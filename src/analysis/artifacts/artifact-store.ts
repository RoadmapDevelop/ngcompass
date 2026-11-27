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
import { createArtifactDependencyTracker } from './dependency-tracker.js';

export interface CreateAnalysisArtifactStoreOptions {
  readonly workspaceRoot: string;
  readonly projectId?: string;
  readonly cacheNamespace?: string;
  readonly providers: readonly ArtifactProvider<unknown>[];
  readonly session?: AnalysisSession;
  readonly metrics?: ArtifactMetricsCollector;
  readonly debug?: boolean;
}

/**
 * Creates a run-local AnalysisArtifactStore with lazy on-demand computation,
 * concurrent in-flight deduplication, transitive dependency tracking, and disposal.
 */
export function createAnalysisArtifactStore(
  options: CreateAnalysisArtifactStoreOptions
): AnalysisArtifactStore {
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
  const inFlight = new Map<string, Promise<Artifact<unknown>>>();
  const dependencyTracker = createArtifactDependencyTracker();
  const metrics = options.metrics ?? createArtifactMetricsCollector();
  let disposed = false;

  const assertNotDisposed = (): void => {
    if (disposed) {
      throw new Error('Cannot access AnalysisArtifactStore after dispose().');
    }
  };

  const resolveProvider = <T>(
    capability: CapabilityToken<T>
  ): ArtifactProvider<T> => {
    const provider = providersById.get(capability.id);
    if (!provider) {
      throw new Error(
        `No ArtifactProvider registered for capability "${serializeCapabilityKey(capability)}".`
      );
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
    const key = buildArtifactKey(provider, namespace, normalizedSubject);

    const existing = artifacts.get(key);
    if (existing) {
      metrics.recordMemoryHit(capability.id);
      return Promise.resolve(existing as Artifact<T>);
    }

    if (stack.has(key)) {
      return Promise.reject(
        new Error(
          `Circular ArtifactProvider dependency detected while resolving "${capability.id}".`
        )
      );
    }

    const pending = inFlight.get(key);
    if (pending) {
      metrics.recordCoalescedWait(capability.id);
      return pending as Promise<Artifact<T>>;
    }

    const nextStack = new Set(stack);
    nextStack.add(key);

    const work = (async (): Promise<Artifact<T>> => {
      const start = performance.now();
      const depValues = new Map<string, unknown>();
      const depKeys: string[] = [];
      const depHashes: string[] = [];

      for (const dep of provider.dependsOn) {
        if (!providersById.has(dep.token.id)) {
          if (dep.optional) continue;
          throw new Error(
            `Missing required dependency "${dep.token.id}" for provider "${capability.id}".`
          );
        }
        const depArtifact = await resolveArtifactInternal(
          dep.token,
          normalizedSubject,
          nextStack
        );
        depValues.set(dep.token.id, depArtifact.value);
        depKeys.push(depArtifact.key);
        depHashes.push(depArtifact.contentHash);
      }

      const value = await provider.compute({
        workspaceRoot: options.workspaceRoot,
        ...(normalizedSubject.projectId !== undefined
          ? { projectId: normalizedSubject.projectId }
          : {}),
        ...(normalizedSubject.filePath !== undefined
          ? { filePath: normalizedSubject.filePath }
          : {}),
        dependencies: createCapabilityReader(depValues),
      });

      const durationMs = performance.now() - start;
      const contentHash = deriveArtifactContentHash(
        serializeCapabilityKey(provider.provides),
        normalizedSubject.subjectKey,
        value,
        depHashes
      );

      const artifact: Artifact<T> = Object.freeze({
        key,
        capabilityId: provider.provides.id,
        capabilityVersion: provider.provides.version,
        scope: provider.scope,
        subject: normalizedSubject.subjectKey,
        contentHash,
        value,
        dependencies: Object.freeze([...depKeys]),
        createdAt: Date.now(),
        source: 'computed',
      });

      metrics.recordMiss(capability.id, durationMs);
      dependencyTracker.record(key, depKeys);
      if (!disposed) {
        artifacts.set(key, artifact);
      }
      return artifact;
    })().finally(() => {
      inFlight.delete(key);
    });

    inFlight.set(key, work);
    return work;
  };

  const dispose = (): void => {
    if (disposed) return;
    if (options.debug) {
      metrics.emitDebugSummary(namespace);
    }
    disposed = true;
    artifacts.clear();
    inFlight.clear();
    dependencyTracker.clear();
  };

  options.session?.registerDisposer(dispose);

  return {
    async get<T>(
      capability: CapabilityToken<T>,
      subject?: ArtifactSubject
    ): Promise<T> {
      const artifact = await resolveArtifactInternal(
        capability,
        normalizeArtifactSubject(subject, options.projectId),
        new Set()
      );
      return artifact.value;
    },

    getArtifact<T>(
      capability: CapabilityToken<T>,
      subject?: ArtifactSubject
    ): Promise<Artifact<T>> {
      return resolveArtifactInternal(
        capability,
        normalizeArtifactSubject(subject, options.projectId),
        new Set()
      );
    },

    has(
      capability: CapabilityToken<unknown>,
      subject?: ArtifactSubject
    ): boolean {
      if (disposed) return false;
      const provider = providersById.get(capability.id);
      if (!provider) return false;
      const key = buildArtifactKey(
        provider,
        namespace,
        normalizeArtifactSubject(subject, options.projectId)
      );
      return artifacts.has(key);
    },

    getDependencies(artifactKey: string): readonly string[] {
      return dependencyTracker.getDirect(artifactKey);
    },

    getTransitiveDependencies(artifactKey: string): readonly string[] {
      return dependencyTracker.getTransitive(artifactKey);
    },

    getMetrics(): ArtifactMetricsSnapshot {
      return metrics.snapshot();
    },

    dispose,
  };
}
