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

interface ResultCacheState {
  readonly driver: AsyncDriver<unknown>;
  readonly metadata: ReturnType<typeof createResultMetadataStore>;
  readonly pendingWrites: Map<string, unknown>;
}

async function flushPendingToDriver(
  driver: AsyncDriver<unknown>,
  entries: ReadonlyArray<readonly [string, unknown]>
): Promise<void> {
  const now = Date.now();
  if (driver.bulkSet) {
    const all: Array<readonly [string, unknown]> = [];
    for (const [hash, result] of entries) {
      all.push([hash, result], [getResultMetadataKey(hash), createInitialMetadata(hash, now)]);
    }
    await driver.bulkSet(all);
    return;
  }

  for (let i = 0; i < entries.length; i += RESULT_CACHE_BATCH_SIZE) {
    const batch = entries.slice(i, i + RESULT_CACHE_BATCH_SIZE);
    await Promise.all(batch.map(([hash, result]) => driver.set(hash, result)));
    await Promise.all(
      batch.map(([hash]) =>
        driver.set(getResultMetadataKey(hash), createInitialMetadata(hash, now))
      )
    );
  }
}

async function drainPendingWrites(state: ResultCacheState): Promise<void> {
  if (state.pendingWrites.size === 0) return;
  const entries = [...state.pendingWrites.entries()];
  state.pendingWrites.clear();
  await flushPendingToDriver(state.driver, entries);
  debug('cache', `Flushed ${entries.length} buffered results to disk`);
}

async function readSingleResult<T>(
  state: ResultCacheState,
  hash: string
): Promise<T | undefined> {
  if (state.pendingWrites.has(hash)) return state.pendingWrites.get(hash) as T;
  const result = (await state.driver.get(hash)) as T | undefined;
  if (result !== undefined) state.metadata.incrementHitsBackground(hash);
  return result;
}

async function readManyResults<T>(
  state: ResultCacheState,
  hashes: ReadonlyArray<string>
): Promise<ReadonlyMap<string, T>> {
  const results = new Map<string, T>();
  for (let i = 0; i < hashes.length; i += RESULT_CACHE_BATCH_SIZE) {
    const batch = hashes.slice(i, i + RESULT_CACHE_BATCH_SIZE);
    await Promise.all(
      batch.map(async (hash) => {
        const value = await readSingleResult<T>(state, hash);
        if (value !== undefined) results.set(hash, value);
      })
    );
  }
  return results;
}

async function driverHasNoEntries(driver: AsyncDriver<unknown>): Promise<boolean> {
  try {
    return (await driver.getStats()).entries === 0;
  } catch {
    return true;
  }
}

async function checkManyHashes(
  state: ResultCacheState,
  hashes: ReadonlyArray<string>
): Promise<ReadonlySet<string>> {
  if (hashes.length === 0) return new Set<string>();
  const hasPending = hashes.some((h) => state.pendingWrites.has(h));
  if (!hasPending && (await driverHasNoEntries(state.driver))) {
    return new Set<string>();
  }

  const existing = new Set<string>();
  for (let i = 0; i < hashes.length; i += RESULT_CACHE_BATCH_SIZE) {
    const batch = hashes.slice(i, i + RESULT_CACHE_BATCH_SIZE);
    await Promise.all(
      batch.map(async (hash) => {
        if (state.pendingWrites.has(hash) || (await state.driver.has(hash))) {
          existing.add(hash);
        }
      })
    );
  }
  return existing;
}

async function readResultWithMetadata<T>(
  state: ResultCacheState,
  hash: string
): Promise<CacheEntry<T> | undefined> {
  const result = (
    state.pendingWrites.has(hash)
      ? state.pendingWrites.get(hash)
      : await state.driver.get(hash)
  ) as T | undefined;
  if (result === undefined) return undefined;

  const meta = await state.metadata.getOrCreate(hash);
  await state.metadata.incrementHits(hash);
  return { result, metadata: meta };
}

async function readManyWithMetadata<T>(
  state: ResultCacheState,
  hashes: ReadonlyArray<string>
): Promise<ReadonlyMap<string, CacheEntry<T>>> {
  const entries = new Map<string, CacheEntry<T>>();
  const metadataUpdates: Array<readonly [string, CacheMetadata]> = [];

  for (let i = 0; i < hashes.length; i += RESULT_CACHE_BATCH_SIZE) {
    const batch = hashes.slice(i, i + RESULT_CACHE_BATCH_SIZE);
    await Promise.all(
      batch.map(async (hash) => {
        const result = (
          state.pendingWrites.has(hash)
            ? state.pendingWrites.get(hash)
            : await state.driver.get(hash)
        ) as T | undefined;
        if (result === undefined) return;
        const current = await state.metadata.getOrCreate(hash);
        const updated: CacheMetadata = {
          ...current,
          hits: current.hits + 1,
          lastAccess: Date.now(),
        };
        entries.set(hash, { result, metadata: updated });
        metadataUpdates.push([hash, updated]);
      })
    );
  }

  if (metadataUpdates.length > 0) {
    await state.metadata.writeBatch(metadataUpdates);
  }
  return entries;
}

export const createResultCache = (
  driver: AsyncDriver<unknown>
): ResultCache => {
  const state: ResultCacheState = {
    driver,
    metadata: createResultMetadataStore(driver),
    pendingWrites: new Map<string, unknown>(),
  };

  return {
    get: <T>(hash: string) => readSingleResult<T>(state, hash),
    set: async <T>(hash: string, result: T): Promise<void> => {
      await driver.set(hash, result);
      await state.metadata.getOrCreate(hash);
    },
    has: async (hash: string): Promise<boolean> =>
      state.pendingWrites.has(hash) ? true : driver.has(hash),
    delete: async (hash: string): Promise<void> => {
      state.pendingWrites.delete(hash);
      await driver.delete(hash);
      await state.metadata.delete(hash);
    },
    getMany: <T>(hashes: ReadonlyArray<string>) =>
      readManyResults<T>(state, hashes),
    setMany: async <T>(entries: ReadonlyArray<readonly [string, T]>): Promise<void> => {
      if (entries.length === 0) return;
      for (const [hash, result] of entries) state.pendingWrites.set(hash, result);
      debug('cache', `Buffered ${entries.length} results (total pending: ${state.pendingWrites.size})`);
    },
    hasMany: (hashes) => checkManyHashes(state, hashes),
    getWithMetadata: <T>(hash: string) => readResultWithMetadata<T>(state, hash),
    getManyWithMetadata: <T>(hashes: ReadonlyArray<string>) =>
      readManyWithMetadata<T>(state, hashes),
    updateMetadata: (hash, updates) => state.metadata.update(hash, updates),
    flush: () => drainPendingWrites(state),
  };
};
