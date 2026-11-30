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

function buildNormalizedSubject(
  subjectKey: string,
  filePath?: string,
  projectId?: string
): NormalizedArtifactSubject {
  return {
    ...(filePath !== undefined ? { filePath } : {}),
    ...(projectId !== undefined ? { projectId } : {}),
    subjectKey,
  };
}

/**
 * Normalizes a string or descriptor subject into deterministic scope fields.
 */
export function normalizeArtifactSubject(
  subject: ArtifactSubject | undefined,
  defaultProjectId?: string
): NormalizedArtifactSubject {
  if (subject === undefined) {
    return buildNormalizedSubject(defaultProjectId ?? '', undefined, defaultProjectId);
  }

  if (typeof subject === 'string') {
    return buildNormalizedSubject(subject, subject, defaultProjectId);
  }

  const projectId = subject.projectId ?? defaultProjectId;
  const subjectKey = subject.key ?? subject.filePath ?? projectId ?? '';
  return buildNormalizedSubject(subjectKey, subject.filePath, projectId);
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

export interface DeriveArtifactContentHashInput {
  readonly capabilityKey: string;
  readonly subjectKey: string;
  readonly value: unknown;
  readonly dependencyHashes: readonly string[];
}

function extractDirectStringContent(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (value === null || typeof value !== 'object' || !('content' in value)) {
    return undefined;
  }
  const content = (value as { content?: unknown }).content;
  return typeof content === 'string' ? content : undefined;
}

/**
 * Computes a lightweight, zero-deep-clone content hash for a materialized artifact.
 * Prefers source text content when present; otherwise combines capability identity,
 * subject, and sorted upstream dependency content hashes.
 */
export function deriveArtifactContentHash(
  input: DeriveArtifactContentHashInput
): string {
  const directContent = extractDirectStringContent(input.value);
  if (directContent !== undefined) {
    return sha256Hex(directContent);
  }

  const sortedDeps = [...input.dependencyHashes].sort();
  return sha256Hex(
    `${input.capabilityKey}|${input.subjectKey}|${sortedDeps.join(',')}`
  );
}
