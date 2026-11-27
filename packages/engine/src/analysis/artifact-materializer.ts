/**
 * @fileoverview Framework-neutral, scope-aware ArtifactMaterializer (ARC-12).
 *
 * Computes each requested ArtifactProvider at most once per (namespace, scope, filePath)
 * and resolves upstream capability dependencies topologically with cycle protection.
 */
import {
  createCapabilityReader,
  serializeCapabilityKey,
  type ArtifactProvider,
  type CapabilityToken,
} from '@ngcompass/common';
import type { AnalysisSession } from '../models/index.js';

export interface ArtifactMaterializer {
  resolve<T>(token: CapabilityToken<T>, filePath?: string): Promise<T>;
  materializeForFile(
    tokens: readonly CapabilityToken<unknown>[],
    filePath: string
  ): Promise<ReadonlyMap<string, unknown>>;
  getComputeCounts(): Readonly<Record<string, number>>;
}

function buildScopeKey(
  provider: ArtifactProvider<unknown>,
  cacheNamespace: string,
  filePath?: string
): string {
  const tokenKey = serializeCapabilityKey(provider.provides);
  const salt = provider.cacheVersion ? `@${provider.cacheVersion}` : '';
  if (provider.scope === 'workspace') return `ws:${tokenKey}${salt}`;
  if (provider.scope === 'project') {
    return `proj:${cacheNamespace}:${tokenKey}${salt}`;
  }
  return `file:${cacheNamespace}:${filePath ?? ''}:${tokenKey}${salt}`;
}

/**
 * Creates a session-scoped ArtifactMaterializer namespaced by project cache key.
 */
export function createArtifactMaterializer(params: {
  readonly workspaceRoot: string;
  readonly projectId: string;
  readonly cacheNamespace: string;
  readonly providers: readonly ArtifactProvider<unknown>[];
  readonly session?: AnalysisSession;
}): ArtifactMaterializer {
  const providersById = new Map<string, ArtifactProvider<unknown>>();
  for (const provider of params.providers) {
    providersById.set(provider.provides.id, provider);
  }

  const cache = params.session
    ? params.session.getOrCreateCache<string, unknown>(
        `artifact-materializer:${params.cacheNamespace}`
      )
    : new Map<string, unknown>();
  const computeCounts = new Map<string, number>();

  const resolveInternal = async <T>(
    token: CapabilityToken<T>,
    filePath: string | undefined,
    stack: ReadonlySet<string>
  ): Promise<T> => {
    const provider = providersById.get(token.id);
    if (!provider) {
      throw new Error(
        `No ArtifactProvider registered for capability "${serializeCapabilityKey(token)}".`
      );
    }

    const scopeKey = buildScopeKey(provider, params.cacheNamespace, filePath);
    if (cache.has(scopeKey)) {
      return cache.get(scopeKey) as T;
    }

    if (stack.has(scopeKey)) {
      throw new Error(
        `Circular ArtifactProvider dependency detected while resolving "${token.id}".`
      );
    }

    const nextStack = new Set(stack);
    nextStack.add(scopeKey);

    const depValues = new Map<string, unknown>();
    for (const dep of provider.dependsOn) {
      if (!providersById.has(dep.token.id)) {
        if (dep.optional) continue;
        throw new Error(
          `Missing required dependency "${dep.token.id}" for provider "${token.id}".`
        );
      }
      const depValue = await resolveInternal(dep.token, filePath, nextStack);
      depValues.set(dep.token.id, depValue);
    }

    const value = await provider.compute({
      workspaceRoot: params.workspaceRoot,
      projectId: params.projectId,
      ...(filePath !== undefined ? { filePath } : {}),
      dependencies: createCapabilityReader(depValues),
    });

    cache.set(scopeKey, value);
    computeCounts.set(token.id, (computeCounts.get(token.id) ?? 0) + 1);
    return value as T;
  };

  return {
    resolve: <T>(token: CapabilityToken<T>, filePath?: string): Promise<T> =>
      resolveInternal(token, filePath, new Set()),
    async materializeForFile(
      tokens: readonly CapabilityToken<unknown>[],
      filePath: string
    ): Promise<ReadonlyMap<string, unknown>> {
      const map = new Map<string, unknown>();
      for (const token of tokens) {
        const value = await resolveInternal(token, filePath, new Set());
        map.set(token.id, value);
      }
      return map;
    },
    getComputeCounts(): Readonly<Record<string, number>> {
      return Object.fromEntries(computeCounts.entries());
    },
  };
}
