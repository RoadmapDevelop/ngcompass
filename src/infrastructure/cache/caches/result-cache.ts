import { debug } from '../../../core/index.js';
import type {
  AsyncDriver,
  CacheEntry,
  CacheMetadata,
  ResultCache,
} from '../../../core/index.js';
import {
  createInitialMetadata,
  createResultMetadataStore,
  getResultMetadataKey,
  RESULT_CACHE_BATCH_SIZE,
} from './result-cache-metadata.js';

export const createResultCache = (
  driver: AsyncDriver<unknown>
): ResultCache => {
  const metadata = createResultMetadataStore(driver);
  const pendingWrites = new Map<string, unknown>();

  const drainPendingWrites = async (): Promise<void> => {
    if (pendingWrites.size === 0) return;

    const entries = [...pendingWrites.entries()];
    pendingWrites.clear();

    const now = Date.now();

    if (driver.bulkSet) {
      const all: Array<readonly [string, unknown]> = [];
      for (const [hash, result] of entries) {
        all.push([hash, result]);
        all.push([
          getResultMetadataKey(hash),
          createInitialMetadata(hash, now),
        ]);
      }
      await driver.bulkSet(all);
    } else {
      for (let i = 0; i < entries.length; i += RESULT_CACHE_BATCH_SIZE) {
        const batch = entries.slice(i, i + RESULT_CACHE_BATCH_SIZE);
        await Promise.all(
          batch.map(([hash, result]) => driver.set(hash, result))
        );
        await Promise.all(
          batch.map(([hash]) =>
            driver.set(
              getResultMetadataKey(hash),
              createInitialMetadata(hash, now)
            )
          )
        );
      }
    }

    debug('cache', `Flushed ${entries.length} buffered results to disk`);
  };

  return {
    get: async <T>(hash: string): Promise<T | undefined> => {
      if (pendingWrites.has(hash)) {
        return pendingWrites.get(hash) as T;
      }

      const result = (await driver.get(hash)) as T | undefined;
      if (result !== undefined) {
        metadata.incrementHitsBackground(hash);
      }
      return result;
    },

    set: async <T>(hash: string, result: T): Promise<void> => {
      await driver.set(hash, result);
      await metadata.getOrCreate(hash);
    },

    has: async (hash: string): Promise<boolean> => {
      if (pendingWrites.has(hash)) return true;
      return driver.has(hash);
    },

    delete: async (hash: string): Promise<void> => {
      pendingWrites.delete(hash);
      await driver.delete(hash);
      await metadata.delete(hash);
    },

    getMany: async <T>(
      hashes: ReadonlyArray<string>
    ): Promise<ReadonlyMap<string, T>> => {
      if (hashes.length === 0) return new Map<string, T>();

      const results = new Map<string, T>();

      for (let i = 0; i < hashes.length; i += RESULT_CACHE_BATCH_SIZE) {
        const batch = hashes.slice(i, i + RESULT_CACHE_BATCH_SIZE);
        await Promise.all(
          batch.map(async (hash) => {
            if (pendingWrites.has(hash)) {
              results.set(hash, pendingWrites.get(hash) as T);
              return;
            }

            const result = (await driver.get(hash)) as T | undefined;
            if (result !== undefined) {
              results.set(hash, result);
              metadata.incrementHitsBackground(hash);
            }
          })
        );
      }

      return results;
    },

    setMany: async <T>(
      entries: ReadonlyArray<readonly [string, T]>
    ): Promise<void> => {
      if (entries.length === 0) return;

      for (const [hash, result] of entries) {
        pendingWrites.set(hash, result);
      }

      debug(
        'cache',
        `Buffered ${entries.length} results (total pending: ${pendingWrites.size})`
      );
    },

    hasMany: async (
      hashes: ReadonlyArray<string>
    ): Promise<ReadonlySet<string>> => {
      if (hashes.length === 0) return new Set<string>();

      const hasPending = hashes.some((h) => pendingWrites.has(h));
      if (!hasPending) {
        try {
          const stats = await driver.getStats();
          if (stats.entries === 0) return new Set<string>();
        } catch {
          return new Set<string>();
        }
      }

      const existing = new Set<string>();

      for (let i = 0; i < hashes.length; i += RESULT_CACHE_BATCH_SIZE) {
        const batch = hashes.slice(i, i + RESULT_CACHE_BATCH_SIZE);
        await Promise.all(
          batch.map(async (hash) => {
            if (pendingWrites.has(hash) || (await driver.has(hash))) {
              existing.add(hash);
            }
          })
        );
      }

      return existing;
    },

    getWithMetadata: async <T>(
      hash: string
    ): Promise<CacheEntry<T> | undefined> => {
      const result = (
        pendingWrites.has(hash)
          ? pendingWrites.get(hash)
          : await driver.get(hash)
      ) as T | undefined;

      if (result === undefined) return undefined;

      const meta = await metadata.getOrCreate(hash);
      await metadata.incrementHits(hash);

      return { result, metadata: meta };
    },

    getManyWithMetadata: async <T>(
      hashes: ReadonlyArray<string>
    ): Promise<ReadonlyMap<string, CacheEntry<T>>> => {
      if (hashes.length === 0) return new Map<string, CacheEntry<T>>();

      const entries = new Map<string, CacheEntry<T>>();
      const metadataUpdates: Array<readonly [string, CacheMetadata]> = [];

      for (let i = 0; i < hashes.length; i += RESULT_CACHE_BATCH_SIZE) {
        const batch = hashes.slice(i, i + RESULT_CACHE_BATCH_SIZE);
        await Promise.all(
          batch.map(async (hash) => {
            const result = (
              pendingWrites.has(hash)
                ? pendingWrites.get(hash)
                : await driver.get(hash)
            ) as T | undefined;

            if (result !== undefined) {
              const current = await metadata.getOrCreate(hash);
              const updated: CacheMetadata = {
                ...current,
                hits: current.hits + 1,
                lastAccess: Date.now(),
              };
              entries.set(hash, { result, metadata: updated });
              metadataUpdates.push([hash, updated]);
            }
          })
        );
      }

      if (metadataUpdates.length > 0) {
        await metadata.writeBatch(metadataUpdates);
      }

      return entries;
    },

    updateMetadata: (hash, updates) => metadata.update(hash, updates),

    flush: drainPendingWrites,
  };
};
