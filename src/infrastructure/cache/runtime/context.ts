import path from 'node:path';
import process from 'node:process';
import { createAtomicDriver } from '../drivers/atomic.js';
import { createDiskDriver } from '../drivers/disk.js';
import { createJsonFileDriver } from '../drivers/json-file.js';
import { createMemoryDriver } from '../drivers/memory.js';
import { createPackedFileDriver } from '../drivers/packed.js';
import { CACHE_KEY_PREFIX, CACHE_VERSION } from '../constants.js';
import { computeCompositeHash } from '../caches/hashing.js';
import { createAstCache } from '../caches/ast-cache.js';
import { createConfigCache } from '../caches/config-cache.js';
import { createFileCache } from '../caches/file-cache.js';
import { createMetaCache } from '../caches/meta-cache.js';
import { createPlanCache } from '../caches/plan-cache.js';
import { createResultCache } from '../caches/result-cache.js';
import { createSourceCache } from '../caches/source-cache.js';
import type {
  AstEntry,
  AsyncDriver,
  CacheConfig,
  CacheContext,
  DriverStats,
  FileCacheEntry,
  FileMeta,
  SourceEntry,
  ConfigValidationResult,
} from '../../../core/index.js';

const AST_L1_MAX_ENTRIES = 200;

const SUBDIR = {
  ast: 'ast',
  results: 'results',
  config: 'config',
  meta: 'meta',
  plans: 'plans',
  files: 'files',
  analysis: 'analysis',
} as const;

const MEMORY_LOCATION = '[memory]';

const createAsyncMemoryDriver = <T>(
  maxItems?: number,
  ttl?: number
): AsyncDriver<T> => {
  const driver = createMemoryDriver<T>({ maxItems, ttl });
  return {
    get: async (key) => driver.get(key),
    set: async (key, value) => {
      driver.set(key, value);
    },
    has: async (key) => driver.has(key),
    delete: async (key) => {
      driver.delete(key);
    },
    clear: async () => {
      driver.clear();
    },
    getStats: async (): Promise<DriverStats> => driver.getStats(),
  };
};

type PrunableDriver = AsyncDriver<AstEntry> & { prune: () => Promise<void> };

const isPrunableDriver = (
  driver: AsyncDriver<AstEntry>
): driver is PrunableDriver =>
  'prune' in driver && typeof driver.prune === 'function';

const resolveDiskRoot = (config: CacheConfig): string => {
  if (config.disk?.path) return config.disk.path;
  return path.resolve(process.cwd(), 'node_modules', '.cache', 'ngcompass');
};

const createMemoryOnlyDrivers = (config: CacheConfig) => {
  const memTtl = config.memory?.ttl;
  const memMax = config.memory?.maxItems;
  return {
    cacheLocation: MEMORY_LOCATION,
    sourceDriver: createMemoryDriver<SourceEntry>({ maxItems: memMax }),
    astL1: createMemoryDriver<AstEntry>({ maxItems: AST_L1_MAX_ENTRIES }),
    astL2: createAsyncMemoryDriver<AstEntry>(memMax, memTtl),
    resultDriver: createAsyncMemoryDriver<unknown>(memMax, memTtl),
    configDriver: createAsyncMemoryDriver<ConfigValidationResult>(memMax, memTtl),
    metaDriver: createAsyncMemoryDriver<FileMeta>(memMax, memTtl),
    planDriver: createAsyncMemoryDriver<unknown>(memMax, memTtl),
    fileDriver: createAsyncMemoryDriver<FileCacheEntry>(memMax, memTtl),
    analysisDriver: createAsyncMemoryDriver<unknown>(memMax, memTtl),
  };
};

const createDiskBackedDrivers = (config: CacheConfig) => {
  const diskRoot = resolveDiskRoot(config);
  const diskTtl = config.disk?.ttl;
  const memMax = config.memory?.maxItems;
  return {
    cacheLocation: diskRoot,
    sourceDriver: createMemoryDriver<SourceEntry>({ maxItems: memMax }),
    astL1: createMemoryDriver<AstEntry>({ maxItems: AST_L1_MAX_ENTRIES }),
    astL2: createDiskDriver<AstEntry>({ path: path.join(diskRoot, SUBDIR.ast), ttl: diskTtl }),
    resultDriver: createPackedFileDriver<unknown>({ path: path.join(diskRoot, SUBDIR.results) }),
    configDriver: createAtomicDriver<ConfigValidationResult>({ path: path.join(diskRoot, SUBDIR.config) }),
    metaDriver: createJsonFileDriver<FileMeta>({ path: path.join(diskRoot, SUBDIR.meta) }),
    planDriver: createDiskDriver<unknown>({ path: path.join(diskRoot, SUBDIR.plans), ttl: diskTtl }),
    fileDriver: createDiskDriver<FileCacheEntry>({ path: path.join(diskRoot, SUBDIR.files), ttl: diskTtl }),
    analysisDriver: createDiskDriver<unknown>({ path: path.join(diskRoot, SUBDIR.analysis), ttl: diskTtl }),
  };
};

const createCacheDrivers = (config: CacheConfig) =>
  config.disk?.path
    ? createDiskBackedDrivers(config)
    : createMemoryOnlyDrivers(config);

type CacheDrivers = ReturnType<typeof createCacheDrivers>;

const collectCacheInfo = async (drivers: CacheDrivers) => {
  const astL1Stats = drivers.astL1.getStats();
  const [astL2, config, result, meta, plan, file, analysis] = await Promise.all([
    drivers.astL2.getStats(),
    drivers.configDriver.getStats(),
    drivers.resultDriver.getStats(),
    drivers.metaDriver.getStats(),
    drivers.planDriver.getStats(),
    drivers.fileDriver.getStats(),
    drivers.analysisDriver.getStats(),
  ]);

  const totalSize =
    astL1Stats.size +
    astL2.size +
    config.size +
    result.size +
    meta.size +
    plan.size +
    file.size +
    analysis.size;

  return {
    ast: {
      l1: { entries: astL1Stats.entries, maxEntries: AST_L1_MAX_ENTRIES, size: astL1Stats.size },
      l2: { entries: astL2.entries, size: astL2.size },
    },
    config: { entries: config.entries, size: config.size },
    results: { entries: result.entries, size: result.size },
    totalSize,
    location: drivers.cacheLocation,
    version: CACHE_VERSION,
  };
};

const clearAllCacheDrivers = async (drivers: CacheDrivers): Promise<void> => {
  drivers.sourceDriver.clear();
  drivers.astL1.clear();
  await Promise.all([
    drivers.astL2.clear(),
    drivers.resultDriver.clear(),
    drivers.configDriver.clear(),
    drivers.metaDriver.clear(),
    drivers.planDriver.clear(),
    drivers.fileDriver.clear(),
    drivers.analysisDriver.clear(),
  ]);
};

const clearCacheByType = async (
  drivers: CacheDrivers,
  type: 'ast' | 'config' | 'results' | 'all'
): Promise<void> => {
  switch (type) {
    case 'ast':
      drivers.astL1.clear();
      await drivers.astL2.clear();
      return;
    case 'config':
      await drivers.configDriver.clear();
      return;
    case 'results':
      await Promise.all([drivers.resultDriver.clear(), drivers.analysisDriver.clear()]);
      return;
    case 'all':
      await clearAllCacheDrivers(drivers);
  }
};

export const createCacheContext = (config: CacheConfig = {}): CacheContext => {
  const drivers = createCacheDrivers(config);
  const results = createResultCache(drivers.resultDriver);
  const metas = createMetaCache(drivers.metaDriver);
  const analysis = createResultCache(drivers.analysisDriver);

  return {
    sources: createSourceCache(drivers.sourceDriver),
    asts: createAstCache(drivers.astL1, drivers.astL2),
    results,
    configs: createConfigCache(drivers.configDriver),
    metas,
    plans: createPlanCache(drivers.planDriver),
    files: createFileCache(drivers.fileDriver),
    analysis,
    computeHash: (content, salt) =>
      computeCompositeHash(content, salt ?? CACHE_KEY_PREFIX),
    prune: async () => {
      if (isPrunableDriver(drivers.astL2)) await drivers.astL2.prune();
    },
    clear: () => clearAllCacheDrivers(drivers),
    clearType: (type) => clearCacheByType(drivers, type),
    flush: async () => {
      await Promise.all([results.flush(), analysis.flush(), metas.flush()]);
    },
    getCachePath: () => drivers.cacheLocation,
    getInfo: () => collectCacheInfo(drivers),
  };
};
