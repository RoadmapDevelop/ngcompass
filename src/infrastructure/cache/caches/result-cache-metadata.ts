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

async function getOrCreateMetadata(
  driver: AsyncDriver<unknown>,
  hash: string
): Promise<CacheMetadata> {
  const metaKey = getResultMetadataKey(hash);
  const existing = (await driver.get(metaKey)) as CacheMetadata | undefined;
  if (existing) return existing;

  const newMeta = createInitialMetadata(hash, Date.now());
  await driver.set(metaKey, newMeta);
  return newMeta;
}

async function incrementMetadataHits(
  driver: AsyncDriver<unknown>,
  hash: string
): Promise<void> {
  const meta = await getOrCreateMetadata(driver, hash);
  await driver.set(getResultMetadataKey(hash), {
    ...meta,
    hits: meta.hits + 1,
    lastAccess: Date.now(),
  });
}

async function updateMetadata(
  driver: AsyncDriver<unknown>,
  hash: string,
  updates: Partial<CacheMetadata>
): Promise<void> {
  const existing =
    ((await driver.get(getResultMetadataKey(hash))) as
      | CacheMetadata
      | undefined) ?? (await getOrCreateMetadata(driver, hash));
  await driver.set(getResultMetadataKey(hash), { ...existing, ...updates });
}

async function writeMetadataBatch(
  driver: AsyncDriver<unknown>,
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
}

async function deleteMetadata(
  driver: AsyncDriver<unknown>,
  hash: string
): Promise<void> {
  try {
    await driver.delete(getResultMetadataKey(hash));
  } catch (error) {
    debug(
      'cache',
      `Failed to delete metadata for ${hash}: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

export const createResultMetadataStore = (
  driver: AsyncDriver<unknown>
): ResultMetadataStore => ({
  getOrCreate: (hash) => getOrCreateMetadata(driver, hash),
  incrementHits: (hash) => incrementMetadataHits(driver, hash),
  incrementHitsBackground: (hash) => {
    incrementMetadataHits(driver, hash).catch((err) => {
      debug(
        'cache',
        `incrementHits failed for ${hash}: ${err instanceof Error ? err.message : String(err)}`
      );
    });
  },
  update: (hash, updates) => updateMetadata(driver, hash, updates),
  writeBatch: (updates) => writeMetadataBatch(driver, updates),
  delete: (hash) => deleteMetadata(driver, hash),
});
