/**
 * @fileoverview Result cache metadata helpers (ARC-24).
 */
import { debug } from '../../../core/index.js';
import type { AsyncDriver, CacheMetadata } from '../../../core/index.js';

export const RESULT_CACHE_BATCH_SIZE = 200;

export const getResultMetadataKey = (hash: string): string => `${hash}.meta`;

export const createInitialMetadata = (
  hash: string,
  now: number
): CacheMetadata => ({
  taskId: hash,
  timestamp: now,
  hits: 0,
  lastAccess: now,
});

export interface ResultMetadataStore {
  getOrCreate(hash: string): Promise<CacheMetadata>;
  incrementHits(hash: string): Promise<void>;
  incrementHitsBackground(hash: string): void;
  update(hash: string, updates: Partial<CacheMetadata>): Promise<void>;
  writeBatch(updates: ReadonlyArray<readonly [string, CacheMetadata]>): Promise<void>;
  delete(hash: string): Promise<void>;
}

export const createResultMetadataStore = (
  driver: AsyncDriver<unknown>
): ResultMetadataStore => {
  const getOrCreate = async (hash: string): Promise<CacheMetadata> => {
    const metaKey = getResultMetadataKey(hash);
    const existing = (await driver.get(metaKey)) as CacheMetadata | undefined;
    if (existing) return existing;

    const newMeta = createInitialMetadata(hash, Date.now());
    await driver.set(metaKey, newMeta);
    return newMeta;
  };

  const incrementHits = async (hash: string): Promise<void> => {
    const meta = await getOrCreate(hash);
    const updated: CacheMetadata = {
      ...meta,
      hits: meta.hits + 1,
      lastAccess: Date.now(),
    };
    await driver.set(getResultMetadataKey(hash), updated);
  };

  return {
    getOrCreate,
    incrementHits,
    incrementHitsBackground(hash: string): void {
      incrementHits(hash).catch((err) => {
        debug(
          'cache',
          `incrementHits failed for ${hash}: ${err instanceof Error ? err.message : String(err)}`
        );
      });
    },
    async update(
      hash: string,
      updates: Partial<CacheMetadata>
    ): Promise<void> {
      const existing =
        ((await driver.get(getResultMetadataKey(hash))) as
          | CacheMetadata
          | undefined) ?? (await getOrCreate(hash));
      await driver.set(getResultMetadataKey(hash), {
        ...existing,
        ...updates,
      });
    },
    async writeBatch(
      updates: ReadonlyArray<readonly [string, CacheMetadata]>
    ): Promise<void> {
      for (let i = 0; i < updates.length; i += RESULT_CACHE_BATCH_SIZE) {
        const batch = updates.slice(i, i + RESULT_CACHE_BATCH_SIZE);
        await Promise.all(
          batch.map(([hash, updated]) =>
            driver.set(getResultMetadataKey(hash), updated)
          )
        );
      }
    },
    async delete(hash: string): Promise<void> {
      try {
        await driver.delete(getResultMetadataKey(hash));
      } catch (error) {
        debug(
          'cache',
          `Failed to delete metadata for ${hash}: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    },
  };
};
