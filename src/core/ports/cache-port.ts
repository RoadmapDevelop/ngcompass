/**
 * @fileoverview Minimal cache storage port and core cache summary contract (ARC-21).
 *
 * Keeps reporters and analysis kernels decoupled from concrete disk/memory drivers.
 */

export interface CachePortStats {
  readonly entries: number;
  readonly size: number;
}

export interface CachePort<T = unknown> {
  get(key: string): Promise<T | undefined>;
  set(key: string, value: T): Promise<void>;
  has(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  getStats?(): Promise<CachePortStats>;
  flush?(): Promise<void>;
}

/**
 * Serializable cache inspection summary rendered by CacheReporter.
 * Owned by core so reporters never depend on @ngcompass/cache.
 */
export interface CacheInfo {
  readonly ast: {
    readonly l1: {
      readonly entries: number;
      readonly maxEntries: number;
      readonly size: number;
    };
    readonly l2: {
      readonly entries: number;
      readonly size: number;
    };
  };
  readonly config: {
    readonly entries: number;
    readonly size: number;
  };
  readonly results: {
    readonly entries: number;
    readonly size: number;
  };
  readonly totalSize: number;
  readonly location: string;
  readonly version: string;
}

export type CacheSummary = CacheInfo;
