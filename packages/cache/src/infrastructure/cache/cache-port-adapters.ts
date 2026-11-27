/**
 * @fileoverview CachePort adapters over memory and persistent disk drivers (ARC-21).
 */
import type { CachePort, CachePortStats } from '@ngcompass/common';
import { createDiskDriver } from '../../drivers/disk.js';
import { createMemoryDriver } from '../../drivers/memory.js';
import type {
  AsyncDriver,
  DriverConfig,
  MemoryDriverConfig,
} from '../../models/driver.js';

/**
 * Adapts an existing AsyncDriver<T> into the core CachePort<T> contract.
 */
export function adaptAsyncDriverToCachePort<T = unknown>(
  driver: AsyncDriver<T>
): CachePort<T> {
  return {
    get: (key: string): Promise<T | undefined> => driver.get(key),
    set: (key: string, value: T): Promise<void> => driver.set(key, value),
    has: (key: string): Promise<boolean> => driver.has(key),
    delete: (key: string): Promise<void> => driver.delete(key),
    clear: (): Promise<void> => driver.clear(),
    getStats: async (): Promise<CachePortStats> => {
      const stats = await driver.getStats();
      return { entries: stats.entries, size: stats.size };
    },
    flush: async (): Promise<void> => {
      // AsyncDriver writes are already flushed on set/bulkSet.
    },
  };
}

export function createMemoryCachePortAdapter<T = unknown>(
  config: MemoryDriverConfig = {}
): CachePort<T> {
  const driver = createMemoryDriver<T>(config);
  return {
    async get(key: string): Promise<T | undefined> {
      return driver.get(key);
    },
    async set(key: string, value: T): Promise<void> {
      driver.set(key, value);
    },
    async has(key: string): Promise<boolean> {
      return driver.has(key);
    },
    async delete(key: string): Promise<void> {
      driver.delete(key);
    },
    async clear(): Promise<void> {
      driver.clear();
    },
    async getStats(): Promise<CachePortStats> {
      const stats = driver.getStats();
      return { entries: stats.entries, size: stats.size };
    },
    async flush(): Promise<void> {
      // No-op for in-memory driver.
    },
  };
}

export function createDiskCachePortAdapter<T = unknown>(
  config: DriverConfig & { readonly path: string }
): CachePort<T> {
  return adaptAsyncDriverToCachePort(createDiskDriver<T>(config));
}
