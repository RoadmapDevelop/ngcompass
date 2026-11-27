/**
 * @fileoverview Canonical artifact key and lightweight content-hash helpers (ARC-22).
 */
import crypto from 'node:crypto';
import {
  serializeCapabilityKey,
  type ArtifactProvider,
  type ArtifactSubject,
} from '../../core/index.js';

export interface NormalizedArtifactSubject {
  readonly filePath?: string;
  readonly projectId?: string;
  readonly subjectKey: string;
}

/**
 * Normalizes a string or descriptor subject into deterministic scope fields.
 */
export function normalizeArtifactSubject(
  subject: ArtifactSubject | undefined,
  defaultProjectId?: string
): NormalizedArtifactSubject {
  if (subject === undefined) {
    return {
      ...(defaultProjectId !== undefined
        ? { projectId: defaultProjectId }
        : {}),
      subjectKey: defaultProjectId ?? '',
    };
  }

  if (typeof subject === 'string') {
    return {
      filePath: subject,
      ...(defaultProjectId !== undefined
        ? { projectId: defaultProjectId }
        : {}),
      subjectKey: subject,
    };
  }

  const projectId = subject.projectId ?? defaultProjectId;
  const subjectKey = subject.key ?? subject.filePath ?? projectId ?? '';
  return {
    ...(subject.filePath !== undefined ? { filePath: subject.filePath } : {}),
    ...(projectId !== undefined ? { projectId } : {}),
    subjectKey,
  };
}

/**
 * Builds a deterministic run-local canonical key for (provider, namespace, subject).
 */
export function buildArtifactKey(
  provider: ArtifactProvider<unknown>,
  cacheNamespace: string,
  subject: NormalizedArtifactSubject
): string {
  const tokenKey = serializeCapabilityKey(provider.provides);
  const salt = provider.cacheVersion ? `@${provider.cacheVersion}` : '';

  if (provider.scope === 'workspace') {
    return `ws:${tokenKey}${salt}`;
  }
  if (provider.scope === 'project') {
    const projectScope = subject.projectId ?? cacheNamespace;
    return `proj:${cacheNamespace}:${projectScope}:${tokenKey}${salt}`;
  }
  return `file:${cacheNamespace}:${subject.filePath ?? subject.subjectKey}:${tokenKey}${salt}`;
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Computes a lightweight, zero-deep-clone content hash for a materialized artifact.
 * Prefers source text content when present; otherwise combines capability identity,
 * subject, and sorted upstream dependency content hashes.
 */
export function deriveArtifactContentHash(
  capabilityKey: string,
  subjectKey: string,
  value: unknown,
  dependencyHashes: readonly string[]
): string {
  if (
    value !== null &&
    typeof value === 'object' &&
    'content' in value &&
    typeof (value as { content?: unknown }).content === 'string'
  ) {
    return sha256Hex((value as { content: string }).content);
  }

  if (typeof value === 'string') {
    return sha256Hex(value);
  }

  const sortedDeps = [...dependencyHashes].sort();
  return sha256Hex(`${capabilityKey}|${subjectKey}|${sortedDeps.join(',')}`);
}
