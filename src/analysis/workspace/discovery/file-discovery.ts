import path from 'node:path';
import {
  debug,
  Ok,
  type FileSystemPort,
  type GitPort,
  type Result,
} from '../../../core/index.js';
import { filterByGlob } from '../filters.js';
import { executeGitDiscovery } from './git.js';
import { executeGlob } from './glob.js';
import type { ExpandedPatterns, NormalizedOptions } from '../models/index.js';

export interface DiscoverFilesInput {
  readonly normalized: NormalizedOptions;
  readonly patterns: ExpandedPatterns;
  readonly isGit: boolean;
  readonly git: GitPort;
  readonly customFs?: FileSystemPort;
}

const walkWithReaddirEntries = async (
  dir: string,
  fs: FileSystemPort,
  out: string[]
): Promise<void> => {
  const entries = await fs.readdirEntries!(dir);
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory) {
      await walkFilesWithPort(fullPath, fs, out);
    } else if (entry.isFile) {
      out.push(fullPath);
    }
  }
};

const walkWithStat = async (
  dir: string,
  fs: FileSystemPort,
  out: string[]
): Promise<void> => {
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

export const walkFilesWithPort = async (
  dir: string,
  fs: FileSystemPort,
  out: string[]
): Promise<void> => {
  if (fs.readdirEntries) {
    await walkWithReaddirEntries(dir, fs, out);
    return;
  }
  await walkWithStat(dir, fs, out);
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

export const discoverFiles = async (
  input: DiscoverFilesInput
): Promise<Result<ReadonlyArray<string>>> => {
  const { normalized, patterns, isGit, git, customFs } = input;
  if (!isGit) {
    debug(
      'scanner',
      'Not a Git repository. Falling back to standard globbing...'
    );
    return runGlobDiscovery(normalized, patterns, customFs);
  }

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
};
