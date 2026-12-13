import { describe, expect, it } from 'vitest';
import {
  ARTIFACT_CACHE_SCHEMA_VERSION,
  buildVersionedArtifactCacheKey,
  type ArtifactCacheKeyInputs,
} from '../../../../src/analysis/artifacts/index.js';

const BASE_INPUTS: ArtifactCacheKeyInputs = {
  frameworkAdapterId: 'angular',
  frameworkAdapterVersion: '19.1.0',
  parserVersion: '0.112.0',
  projectId: 'web-app',
  projectConfigHash: 'cfg-hash-1',
  capabilityId: 'angular.template.ast',
  capabilityVersion: '1.0.0',
  providerCacheVersion: '1',
  subject: 'src/app.component.html',
  contentHash: 'content-hash-1',
  dependencyHashes: ['dep-b', 'dep-a'],
};

describe('buildVersionedArtifactCacheKey (ARC-24)', () => {
  it('is deterministic and order-independent over dependencyHashes', () => {
    const k1 = buildVersionedArtifactCacheKey(BASE_INPUTS);
    const k2 = buildVersionedArtifactCacheKey({
      ...BASE_INPUTS,
      dependencyHashes: ['dep-a', 'dep-b'],
    });

    expect(k1).toBe(k2);
    expect(k1.startsWith(`artifact:${ARTIFACT_CACHE_SCHEMA_VERSION}:angular.template.ast:`)).toBe(
      true
    );
  });

  it('invalidates whenever any version, adapter, project, config, capability, or hash changes', () => {
    const base = buildVersionedArtifactCacheKey(BASE_INPUTS);
    const mutations: Array<[string, Partial<ArtifactCacheKeyInputs>]> = [
      ['schemaVersion', { schemaVersion: 'v2' }],
      ['frameworkAdapterId', { frameworkAdapterId: 'react' }],
      ['frameworkAdapterVersion', { frameworkAdapterVersion: '19.2.0' }],
      ['parserVersion', { parserVersion: '0.113.0' }],
      ['projectId', { projectId: 'admin-app' }],
      ['projectConfigHash', { projectConfigHash: 'cfg-hash-2' }],
      ['capabilityId', { capabilityId: 'typescript.ast' }],
      ['capabilityVersion', { capabilityVersion: '2.0.0' }],
      ['providerCacheVersion', { providerCacheVersion: '2' }],
      ['subject', { subject: 'src/other.component.html' }],
      ['contentHash', { contentHash: 'content-hash-2' }],
      ['dependencyHashes', { dependencyHashes: ['dep-a', 'dep-c'] }],
    ];

    for (const [label, patch] of mutations) {
      const mutated = buildVersionedArtifactCacheKey({ ...BASE_INPUTS, ...patch });
      expect(mutated, `key should change when ${label} changes`).not.toBe(base);
    }
  });
});
