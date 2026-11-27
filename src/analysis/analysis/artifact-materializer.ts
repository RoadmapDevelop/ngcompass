/**
 * @fileoverview Framework-neutral, scope-aware ArtifactMaterializer (ARC-12 / ARC-22).
 *
 * Delegates lazy materialization, in-flight deduplication, dependency tracking,
 * and session disposal to AnalysisArtifactStore while preserving the
 * ArtifactMaterializer facade used by kernel-runner.
 */
import type {
  AnalysisArtifactStore,
  ArtifactProvider,
  CapabilityToken,
} from '../../core/index.js';
import { createAnalysisArtifactStore } from '../artifacts/index.js';
import type { AnalysisSession } from '../models/index.js';

export interface ArtifactMaterializer {
  readonly store: AnalysisArtifactStore;
  resolve<T>(token: CapabilityToken<T>, filePath?: string): Promise<T>;
  materializeForFile(
    tokens: readonly CapabilityToken<unknown>[],
    filePath: string
  ): Promise<ReadonlyMap<string, unknown>>;
  getComputeCounts(): Readonly<Record<string, number>>;
}

/**
 * Creates a session-scoped ArtifactMaterializer backed by AnalysisArtifactStore.
 */
export function createArtifactMaterializer(params: {
  readonly workspaceRoot: string;
  readonly projectId: string;
  readonly cacheNamespace: string;
  readonly providers: readonly ArtifactProvider<unknown>[];
  readonly session?: AnalysisSession;
}): ArtifactMaterializer {
  const store = createAnalysisArtifactStore({
    workspaceRoot: params.workspaceRoot,
    projectId: params.projectId,
    cacheNamespace: params.cacheNamespace,
    providers: params.providers,
    session: params.session,
  });

  return {
    store,
    resolve: <T>(token: CapabilityToken<T>, filePath?: string): Promise<T> =>
      store.get(token, filePath),
    async materializeForFile(
      tokens: readonly CapabilityToken<unknown>[],
      filePath: string
    ): Promise<ReadonlyMap<string, unknown>> {
      const entries = await Promise.all(
        tokens.map(
          async (token) => [token.id, await store.get(token, filePath)] as const
        )
      );
      return new Map<string, unknown>(entries);
    },
    getComputeCounts(): Readonly<Record<string, number>> {
      const metrics = store.getMetrics().byCapability;
      const counts: Record<string, number> = {};
      for (const [capabilityId, entry] of Object.entries(metrics)) {
        if (entry.misses > 0) {
          counts[capabilityId] = entry.misses;
        }
      }
      return counts;
    },
  };
}
