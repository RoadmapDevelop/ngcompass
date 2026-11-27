/**
 * @fileoverview Standardized versioned cache key derivation for AnalysisArtifactStore (ARC-24).
 *
 * Includes framework adapter ID & version, parser version, project identity/config hash,
 * capability ID & version, provider salt, subject, and content/dependency hashes.
 */
import { sha256Hex } from './artifact-key.js';

export const ARTIFACT_CACHE_SCHEMA_VERSION = 'v1';

export interface ArtifactCacheKeyInputs {
  readonly schemaVersion?: string;
  readonly frameworkAdapterId: string;
  readonly frameworkAdapterVersion: string;
  readonly parserVersion: string;
  readonly projectId: string;
  readonly projectConfigHash: string;
  readonly capabilityId: string;
  readonly capabilityVersion: string;
  readonly providerCacheVersion?: string;
  readonly subject: string;
  readonly contentHash: string;
  readonly dependencyHashes?: readonly string[];
}

/**
 * Computes a deterministic, collision-resistant persistent cache key for an artifact.
 */
export function buildVersionedArtifactCacheKey(
  inputs: ArtifactCacheKeyInputs
): string {
  const schemaVersion = inputs.schemaVersion ?? ARTIFACT_CACHE_SCHEMA_VERSION;
  const sortedDeps = inputs.dependencyHashes
    ? [...inputs.dependencyHashes].sort()
    : [];

  const canonical = [
    `schema:${schemaVersion}`,
    `adapter:${inputs.frameworkAdapterId}@${inputs.frameworkAdapterVersion}`,
    `parser:${inputs.parserVersion}`,
    `project:${inputs.projectId}:${inputs.projectConfigHash}`,
    `cap:${inputs.capabilityId}@${inputs.capabilityVersion}`,
    `salt:${inputs.providerCacheVersion ?? ''}`,
    `subject:${inputs.subject}`,
    `content:${inputs.contentHash}`,
    `deps:${sortedDeps.join(',')}`,
  ].join('|');

  const digest = sha256Hex(canonical);
  return `artifact:${schemaVersion}:${inputs.capabilityId}:${digest}`;
}
