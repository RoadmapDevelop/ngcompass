import {
  createMemoryFileSystemPort,
  createMemoryGitPort,
  debug,
  Err,
  Ok,
  time,
  timeEnd,
  type FileSystemPort,
  type Result,
} from '../../../core/index.js';
import { applyFilters } from '../filters.js';
import { normalizeOptions } from '../normalize.js';
import { calculateStats } from '../stats.js';
import { discoverFiles } from './file-discovery.js';
import { isGitRepo } from './git.js';
import { expandPatterns } from './patterns.js';
import {
  buildCachedResult,
  saveToCache,
  serializeScanStats,
  tryLoadFromCache,
  type ScanCacheContext,
} from './scan-cache.js';
import {
  logAndReturnError,
  logFiltering,
  logNormalization,
  logScanEnd,
  logScanStart,
} from './scan-logging.js';
import {
  loadTsConfigPatterns,
  mergeTsConfigPatterns,
} from './tsconfig-patterns.js';
import type {
  ExpandedPatterns,
  NormalizedOptions,
  OnProgressCallback,
  ScanOptions,
  ScanResult,
  ScanTimings,
} from '../models/index.js';

interface ScanPipelineInput {
  readonly cacheContext: ScanCacheContext;
  readonly progress: OnProgressCallback;
  readonly startTime: number;
  readonly normalizationTime: number;
}

interface DiscoveryFilterOutcome {
  readonly files: ReadonlyArray<string>;
  readonly discoveryTime: number;
  readonly filteringTime: number;
}

const resolveScanPatterns = async (
  options: ScanOptions,
  normalized: NormalizedOptions,
  fs: FileSystemPort
): Promise<{
  readonly patterns: ExpandedPatterns;
  readonly normalizationTime: number;
}> => {
  const t0 = performance.now();
  let patterns = expandPatterns(normalized);
  const normalizationTime = performance.now() - t0;
  logNormalization(normalized, patterns);

  if (options.tsConfigPath) {
    const tsPatterns = await loadTsConfigPatterns(
      options.tsConfigPath,
      normalized.rootDir,
      fs
    );
    if (tsPatterns) {
      patterns = mergeTsConfigPatterns(patterns, tsPatterns);
      debug(
        'scanner',
        `tsconfig patterns merged: +${tsPatterns.include.length} include, +${tsPatterns.exclude.length} exclude`
      );
    }
  }

  return { patterns, normalizationTime };
};

const discoverAndFilterFiles = async (
  cacheContext: ScanCacheContext,
  progress: OnProgressCallback
): Promise<Result<DiscoveryFilterOutcome>> => {
  const { normalized, patterns, isGit, options, fs, git } = cacheContext;
  progress('discovering', 0);
  const t1 = performance.now();
  const discoveryResult = await discoverFiles({
    normalized,
    patterns,
    isGit,
    git,
    customFs: options.useNativeGlob ? undefined : options.fs,
  });
  if (!discoveryResult.ok) {
    logAndReturnError('Scan', discoveryResult.error);
    return discoveryResult;
  }

  const discoveryTime = performance.now() - t1;
  progress('filtering', discoveryResult.data.length);

  const t2 = performance.now();
  const filterResult = await applyFilters(
    { files: discoveryResult.data },
    normalized,
    fs
  );
  if (!filterResult.ok) {
    logAndReturnError('Filter', filterResult.error);
    return filterResult;
  }

  const { files, filtered } = filterResult.data;
  const filteringTime = performance.now() - t2;
  logFiltering(files.length, filtered);
  return Ok({ files, discoveryTime, filteringTime });
};

const finalizeScanResult = async (
  input: ScanPipelineInput,
  outcome: DiscoveryFilterOutcome
): Promise<Result<ScanResult>> => {
  const { cacheContext, progress, startTime, normalizationTime } = input;
  progress('calculating-stats', outcome.files.length);
  const stats = await calculateStats(outcome.files, startTime, {
    cacheHit: false,
    fs: cacheContext.fs,
  });
  await saveToCache({
    context: cacheContext,
    files: outcome.files,
    stats: serializeScanStats(stats),
  });

  const totalTime = timeEnd('file-scan');
  logScanEnd(stats, totalTime);
  progress('complete', outcome.files.length);

  const timings: ScanTimings = {
    normalization: normalizationTime,
    discovery: outcome.discoveryTime,
    filtering: outcome.filteringTime,
    total: totalTime,
  };
  return Ok({ files: outcome.files, stats, timestamp: Date.now(), timings });
};

const prepareScanContext = async (
  options: ScanOptions
): Promise<
  Result<{
    readonly cacheContext: ScanCacheContext;
    readonly normalizationTime: number;
  }>
> => {
  const fs = options.fs ?? createMemoryFileSystemPort();
  const git = options.git ?? createMemoryGitPort();
  const normalized = normalizeOptions(options);
  const { patterns, normalizationTime } = await resolveScanPatterns(
    options,
    normalized,
    fs
  );

  if (!(await fs.exists(normalized.rootDir))) {
    timeEnd('file-scan');
    return Err(
      new Error(
        `rootDir does not exist or is not accessible: ${normalized.rootDir}`
      )
    );
  }

  const isGit = await isGitRepo(normalized.rootDir, git);
  return Ok({
    cacheContext: { normalized, patterns, isGit, options, fs, git },
    normalizationTime,
  });
};

export const scan = async (
  options: ScanOptions
): Promise<Result<ScanResult>> => {
  time('file-scan');
  const startTime = performance.now();
  const progress: OnProgressCallback = options.onProgress ?? (() => undefined);

  logScanStart(options);
  progress('normalizing', 0);

  const prepared = await prepareScanContext(options);
  if (!prepared.ok) return prepared;

  const { cacheContext, normalizationTime } = prepared.data;
  const cacheResult = await tryLoadFromCache(cacheContext);
  if (cacheResult) {
    progress('complete', cacheResult.files.length);
    return buildCachedResult(cacheResult, startTime);
  }

  const outcome = await discoverAndFilterFiles(cacheContext, progress);
  if (!outcome.ok) return outcome;

  return finalizeScanResult(
    { cacheContext, progress, startTime, normalizationTime },
    outcome.data
  );
};
