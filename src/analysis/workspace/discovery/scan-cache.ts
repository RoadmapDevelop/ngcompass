import path from 'node:path';
import {
  debug,
  Ok,
  stableSerialize,
  type FileSystemPort,
  type GitPort,
  type Result,
  type FileCacheEntry,
} from '../../../core/index.js';
import { getDirectoryFingerprint, getRepoFingerprint } from './git.js';
import type {
  ExpandedPatterns,
  NormalizedOptions,
  ScanOptions,
  ScanResult,
  ScanStatistics,
} from '../models/index.js';

const SCAN_CACHE_VERSION = 'v1';

export interface CachedScanStatistics {
  readonly totalFiles: number;
  readonly byExtension: ReadonlyArray<readonly [string, number]>;
  readonly totalSize: number;
  readonly scanTime: number;
  readonly cacheHit: boolean;
}

export interface ScanCacheContext {
  readonly normalized: NormalizedOptions;
  readonly patterns: ExpandedPatterns;
  readonly isGit: boolean;
  readonly options: ScanOptions;
  readonly fs: FileSystemPort;
  readonly git: GitPort;
}

export interface SaveScanCacheInput {
  readonly context: ScanCacheContext;
  readonly files: ReadonlyArray<string>;
  readonly stats: CachedScanStatistics;
}

const getCacheKey = async (
  context: ScanCacheContext
): Promise<string | null> => {
  const { normalized, patterns, isGit, options, fs, git } = context;
  if (!options.cache) return null;

  const fingerprint = isGit
    ? await getRepoFingerprint(normalized.rootDir, git, fs)
    : await getDirectoryFingerprint(normalized.rootDir, fs);

  if (!fingerprint) return null;

  return options.cache.computeHash(
    [
      normalized.rootDir,
      stableSerialize(patterns),
      fingerprint,
      SCAN_CACHE_VERSION,
    ].join('|')
  );
};

export const tryLoadFromCache = async (
  context: ScanCacheContext
): Promise<FileCacheEntry | null> => {
  const key = await getCacheKey(context);
  if (!key || !context.options.cache) return null;

  const cached = await context.options.cache.files.get(key);
  if (cached) {
    debug('scanner', `Cache HIT. Loaded ${cached.files.length} files.`);
    return cached;
  }
  return null;
};

export const saveToCache = async (input: SaveScanCacheInput): Promise<void> => {
  const { context, files, stats } = input;
  if (!context.options.cache || files.length === 0) return;

  const key = await getCacheKey(context);
  if (!key) return;

  await context.options.cache.files.set(key, [...files], stats);
  debug('scanner', 'File list cached.');
};

const groupCachedFilesByExtension = (
  files: ReadonlyArray<string>
): ReadonlyMap<string, number> => {
  const byExtension = new Map<string, number>();
  for (const file of files) {
    const ext = path.extname(file) || '.no-extension';
    byExtension.set(ext, (byExtension.get(ext) ?? 0) + 1);
  }
  return byExtension;
};

const normalizeExtensionCounts = (
  value: unknown
): ReadonlyMap<string, number> | null => {
  if (value instanceof Map) return value;
  if (!Array.isArray(value)) return null;

  const byExtension = new Map<string, number>();
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2) return null;
    const [extension, count] = entry;
    if (typeof extension !== 'string' || typeof count !== 'number') return null;
    byExtension.set(extension, count);
  }
  return byExtension;
};

const normalizeCachedStats = (value: unknown): ScanStatistics | null => {
  if (!value || typeof value !== 'object') return null;
  const stats = value as Partial<CachedScanStatistics>;
  if (
    typeof stats.totalFiles !== 'number' ||
    typeof stats.totalSize !== 'number' ||
    typeof stats.scanTime !== 'number' ||
    typeof stats.cacheHit !== 'boolean'
  ) {
    return null;
  }

  const byExtension = normalizeExtensionCounts(stats.byExtension);
  if (!byExtension) return null;

  return {
    totalFiles: stats.totalFiles,
    byExtension,
    totalSize: stats.totalSize,
    scanTime: stats.scanTime,
    cacheHit: stats.cacheHit,
  };
};

export const buildCachedResult = (
  cached: FileCacheEntry,
  startTime: number
): Result<ScanResult> => {
  const totalTime = performance.now() - startTime;
  const cachedStats = normalizeCachedStats(cached.stats);

  const stats: ScanStatistics = cachedStats
    ? { ...cachedStats, scanTime: totalTime, cacheHit: true }
    : {
        totalFiles: cached.files.length,
        byExtension: groupCachedFilesByExtension(cached.files),
        totalSize: 0,
        scanTime: totalTime,
        cacheHit: true,
      };

  return Ok({
    files: cached.files,
    stats,
    timestamp: Date.now(),
    timings: {
      normalization: 0,
      discovery: totalTime,
      filtering: 0,
      total: totalTime,
    },
  });
};

export const serializeScanStats = (
  stats: ScanStatistics
): CachedScanStatistics => ({
  totalFiles: stats.totalFiles,
  byExtension: Array.from(stats.byExtension.entries()),
  totalSize: stats.totalSize,
  scanTime: stats.scanTime,
  cacheHit: stats.cacheHit,
});
