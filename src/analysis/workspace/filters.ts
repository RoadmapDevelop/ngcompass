import {
  createMemoryFileSystemPort,
  Err,
  Ok,
  type FileSystemPort,
  type Result,
} from '../../core/index.js';
import path from 'node:path';
import { minimatch } from 'minimatch';
import { describeError } from './discovery/error-message.js';
import { loadAllGitignoreFilters } from './discovery/gitignore.js';
import type {
  FilteredFileList,
  GitignoreFilter,
  NormalizedOptions,
  RawFileList,
} from './models/index.js';

export const deduplicateFiles = (
  files: ReadonlyArray<string>
): ReadonlyArray<string> => Array.from(new Set(files));

export const applyGitignoreFilter = (
  files: ReadonlyArray<string>,
  rootDir: string,
  filter: GitignoreFilter
): ReadonlyArray<string> => files.filter((file) => filter(file, rootDir));

const applyOptionalGitignore = async (
  files: ReadonlyArray<string>,
  options: NormalizedOptions,
  fs: FileSystemPort
): Promise<Result<ReadonlyArray<string>>> => {
  if (!options.respectGitignore) return Ok(files);
  const filterResult = await loadAllGitignoreFilters(options.rootDir, files, fs);
  if (!filterResult.ok) return filterResult;
  return Ok(applyGitignoreFilter(files, options.rootDir, filterResult.data));
};

export const applyFilters = async (
  rawFiles: RawFileList,
  options: NormalizedOptions,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<Result<FilteredFileList>> => {
  try {
    const startCount = rawFiles.files.length;
    const gitignoreResult = await applyOptionalGitignore(
      rawFiles.files,
      options,
      fs
    );
    if (!gitignoreResult.ok) return gitignoreResult;

    const files = deduplicateFiles(gitignoreResult.data);
    return Ok({ files, filtered: startCount - files.length });
  } catch (error) {
    return Err(new Error(`Filtering failed: ${describeError(error)}`));
  }
};

export const filterByExtension = (
  files: ReadonlyArray<string>,
  extensions: ReadonlyArray<string>
): ReadonlyArray<string> => {
  const extSet = new Set(extensions);
  return files.filter((file) => {
    const dotIndex = file.lastIndexOf('.');
    if (dotIndex === -1) return false;

    const slashIndex = Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\'));
    if (dotIndex <= slashIndex + 1) return false;
    return extSet.has(file.substring(dotIndex));
  });
};

export const filterByPattern = (
  files: ReadonlyArray<string>,
  pattern: RegExp
): ReadonlyArray<string> => files.filter((file) => pattern.test(file));

export const filterByGlob = (
  files: ReadonlyArray<string>,
  includes: ReadonlyArray<string>,
  ignores: ReadonlyArray<string>,
  rootDir: string
): ReadonlyArray<string> =>
  files.filter((file) => {
    const relativePath = path.relative(rootDir, file).replace(/\\/g, '/');
    const isIncluded = includes.some((p) =>
      minimatch(relativePath, p, { dot: true })
    );
    if (!isIncluded) return false;
    const isIgnored = ignores.some((p) =>
      minimatch(relativePath, p, { dot: true })
    );
    return !isIgnored;
  });
