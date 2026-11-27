/**
 * @fileoverview Core AnalysisArtifactStore contract (ARC-22).
 */
import type { CapabilityToken } from '../capabilities/capability-token.js';
import type { Artifact, ArtifactSubject } from './artifact.js';
import type { ArtifactMetricsSnapshot } from './artifact-metrics.js';

export interface AnalysisArtifactStore {
  /**
   * Lazily materializes and returns the artifact value for (capability, subject).
   * Guarantees at-most-once computation per run, including concurrent calls.
   */
  get<T>(capability: CapabilityToken<T>, subject?: ArtifactSubject): Promise<T>;

  /**
   * Returns the full Artifact<T> envelope including contentHash, dependencies, and source.
   */
  getArtifact<T>(
    capability: CapabilityToken<T>,
    subject?: ArtifactSubject
  ): Promise<Artifact<T>>;

  /**
   * Returns true if the artifact is already materialized in the run-local store.
   */
  has(capability: CapabilityToken<unknown>, subject?: ArtifactSubject): boolean;

  /**
   * Returns direct upstream artifact keys recorded for a materialized artifact key.
   */
  getDependencies(artifactKey: string): readonly string[];

  /**
   * Returns all direct and transitive upstream artifact keys in deterministic order.
   */
  getTransitiveDependencies(artifactKey: string): readonly string[];

  /**
   * Returns structured per-capability hit/miss/timing metrics.
   */
  getMetrics(): ArtifactMetricsSnapshot;

  /**
   * Releases all retained artifact references to bound peak memory at session end.
   */
  dispose(): void;
}
