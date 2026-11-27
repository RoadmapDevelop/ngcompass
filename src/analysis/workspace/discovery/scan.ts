import { createMemoryFileSystemPort, createMemoryGitPort } from '../../../core/index.js';
import path from 'node:path';
import {
  debug,
  Err,
  Ok,
  time,
  timeEnd,
  type FileSystemPort,
  type GitPort,
  type Result,
} from '../../../core/index.js';
import { applyFilters, filterByGlob } from '../filters.js';
import { normalizeOptions } from '../normalize.js';
import { calculateStats } from '../stats.js';
import { executeGitDiscovery, isGitRepo } from './git.js';
import { executeGlob } from './glob.js';
import { expandPatterns } from './patterns.js';
import {
  buildCachedResult,
  saveToCache,
  serializeScanStats,
  tryLoadFromCache,
} from './scan-cache.js';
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
  ScanStatistics,
  ScanTimings,
} from '../models/index.js';

const logScanStart = (options: ScanOptions): void => {
  debug('scanner', `Starting file discovery in: ${options.rootDir}`);
  debug('scanner', `Include patterns: ${options.include.join(', ')}`);
  debug('scanner', `Exclude patterns: ${options.exclude.join(', ')}`);
};

const logNormalization = (
  normalized: NormalizedOptions,
  patterns: ExpandedPatterns
): void => {
  debug('scanner', `Normalized rootDir: ${normalized.rootDir}`);
  debug(
    'scanner',
    `Expanded to ${patterns.include.length} include patterns, ${patterns.ignore.length} ignore patterns`
  );
};

const logFiltering = (fileCount: number, filteredCount: number): void => {
  debug(
    'scanner',
    `After filters: ${fileCount} files (${filteredCount} filtered out)`
  );
};

const logScanEnd = (stats: ScanStatistics, scanTime: number): void => {
  debug(
    'scanner',
    `Scan complete: ${stats.totalFiles} files in ${scanTime.toFixed(1)}ms`
  );

  const breakdown = Array.from(stats.byExtension.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([ext, count]) => `${ext}:${count}`)
    .join(', ');
  debug('scanner', `Breakdown: ${breakdown}`);

  if (stats.totalFiles === 0) {
    debug(
      'scanner',
      'No files found matching patterns. Check your include/exclude configuration.'
    );
  }
};

const logAndReturnError = (phase: string, error: Error): void => {
  const scanTime = timeEnd('file-scan');
  debug(
    'scanner',
    `${phase} failed after ${scanTime.toFixed(1)}ms: ${error.message}`
  );
};

const walkFilesWithPort = async (
  dir: string,
  fs: FileSystemPort,
  out: string[]
): Promise<void> => {
  if (fs.readdirEntries) {
    const entries = await fs.readdirEntries(dir);
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory) {
        await walkFilesWithPort(fullPath, fs, out);
      } else if (entry.isFile) {
        out.push(fullPath);
      }
    }
    return;
  }

  const names = await fs.readdir(dir);
  for (const name of names) {
    const fullPath = path.join(dir, name);
    const info = await fs.stat(fullPath);
    if (info.isDirectory) {
      await walkFilesWithPort(fullPath, fs, out);
    } else if (info.isFile) {
      out.push(fullPath);
    }
  }
};

const runGlobDiscovery = async (
  normalized: NormalizedOptions,
  patterns: ExpandedPatterns,
  customFs?: FileSystemPort
): Promise<Result<ReadonlyArray<string>>> => {
  if (customFs) {
    const walked: string[] = [];
    await walkFilesWithPort(normalized.rootDir, customFs, walked);
    const filtered = filterByGlob(
      walked,
      patterns.include,
      patterns.ignore,
      normalized.rootDir
    );
    debug('scanner', `Port walk found ${filtered.length} files`);
    return Ok(filtered);
  }

  const result = await executeGlob(patterns, normalized.rootDir, {
    followSymlinks: normalized.followSymlinks,
    dot: normalized.dot,
  });
  if (!result.ok) return result;
  debug('scanner', `Glob found ${result.data.files.length} files`);
  return Ok(result.data.files);
};

const discoverFiles = async (
  normalized: NormalizedOptions,
  patterns: ExpandedPatterns,
  isGit: boolean,
  git: GitPort,
  customFs?: FileSystemPort
): Promise<Result<ReadonlyArray<string>>> => {
  if (isGit) {
    debug('scanner', 'Git repository detected. Using fast Git discovery...');
    const gitFiles = await executeGitDiscovery(normalized.rootDir, git);

    if (gitFiles.length === 0) {
      debug(
        'scanner',
        'Git discovery returned 0 files — falling back to glob-based scanning.'
      );
      return runGlobDiscovery(normalized, patterns, customFs);
    }

    const filtered = filterByGlob(
      gitFiles,
      patterns.include,
      patterns.ignore,
      normalized.rootDir
    );
    debug(
      'scanner',
      `Git discovery found ${filtered.length} files (after glob filtering)`
    );
    return Ok(filtered);
  }

  debug(
    'scanner',
    'Not a Git repository. Falling back to standard globbing...'
  );
  return runGlobDiscovery(normalized, patterns, customFs);
};

export const scan = async (
  options: ScanOptions
): Promise<Result<ScanResult>> => {
  time('file-scan');
  const startTime = performance.now();
  const progress: OnProgressCallback = options.onProgress ?? (() => undefined);
  const fs = options.fs ?? createMemoryFileSystemPort();
  const git = options.git ?? createMemoryGitPort();

  logScanStart(options);
  progress('normalizing', 0);

  const t0 = performance.now();
  const normalized = normalizeOptions(options);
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

  if (!(await fs.exists(normalized.rootDir))) {
    timeEnd('file-scan');
    return Err(
      new Error(
        `rootDir does not exist or is not accessible: ${normalized.rootDir}`
      )
    );
  }

  const isGit = await isGitRepo(normalized.rootDir, git);

  const cacheResult = await tryLoadFromCache(
    normalized,
    patterns,
    isGit,
    options,
    fs,
    git
  );
  if (cacheResult) {
    progress('complete', cacheResult.files.length);
    return buildCachedResult(cacheResult, startTime);
  }

  progress('discovering', 0);
  const t1 = performance.now();
  const discoveryResult = await discoverFiles(
    normalized,
    patterns,
    isGit,
    git,
    options.useNativeGlob ? undefined : options.fs
  );
  if (!discoveryResult.ok) {
    logAndReturnError('Scan', discoveryResult.error);
    return discoveryResult;
  }

  const rawFiles = discoveryResult.data;
  const discoveryTime = performance.now() - t1;
  progress('filtering', rawFiles.length);

  const t2 = performance.now();
  const filterResult = await applyFilters({ files: rawFiles }, normalized, fs);
  if (!filterResult.ok) {
    logAndReturnError('Filter', filterResult.error);
    return filterResult;
  }

  const finalFiles = filterResult.data.files;
  const filteringTime = performance.now() - t2;
  logFiltering(finalFiles.length, filterResult.data.filtered);

  progress('calculating-stats', finalFiles.length);
  const stats = await calculateStats(finalFiles, startTime, false, fs);
  await saveToCache(
    normalized,
    patterns,
    finalFiles,
    serializeScanStats(stats),
    isGit,
    options,
    fs,
    git
  );

  const totalTime = timeEnd('file-scan');
  logScanEnd(stats, totalTime);
  progress('complete', finalFiles.length);

  const timings: ScanTimings = {
    normalization: normalizationTime,
    discovery: discoveryTime,
    filtering: filteringTime,
    total: totalTime,
  };
  return Ok({ files: finalFiles, stats, timestamp: Date.now(), timings });
};
