/**
 * @fileoverview Core Artifact<T> and ArtifactSubject domain contracts (ARC-22).
 */
import type { ArtifactScope } from '../frameworks/artifact-provider.js';

export type ArtifactSource = 'computed' | 'memory' | 'disk';

/**
 * Identifies the target entity an artifact is materialized for.
 * String subjects are treated as file paths for convenience.
 */
export interface ArtifactSubjectDescriptor {
  readonly filePath?: string;
  readonly projectId?: string;
  readonly key?: string;
}

export type ArtifactSubject = string | ArtifactSubjectDescriptor;

/**
 * Immutable envelope wrapping a materialized artifact value along with
 * content hash, dependency graph edges, and provenance metadata.
 */
export interface Artifact<T = unknown> {
  readonly key: string;
  readonly capabilityId: string;
  readonly capabilityVersion: string;
  readonly scope: ArtifactScope;
  readonly subject: string;
  readonly contentHash: string;
  readonly value: T;
  readonly dependencies: readonly string[];
  readonly createdAt: number;
  readonly source: ArtifactSource;
}
