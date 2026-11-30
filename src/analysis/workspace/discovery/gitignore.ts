import {
  createMemoryFileSystemPort,
  debug,
  Err,
  Ok,
  type FileSystemPort,
  type Result,
} from '../../../core/index.js';
import path from 'node:path';
import ignore, { type Ignore } from 'ignore';
import { describeError } from './error-message.js';
import type { GitignoreFilter } from '../models/index.js';

export const loadGitignore = async (
  rootDir: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string | null> => {
  const gitignorePath = path.join(rootDir, '.gitignore');
  try {
    return await fs.readFile(gitignorePath);
  } catch (error) {
    debug(
      'scanner',
      `Failed to load .gitignore from ${rootDir}: ${describeError(error)}`
    );
    return null;
  }
};

export const createGitignoreFilter = (
  gitignoreContent: string
): GitignoreFilter => {
  const ig: Ignore = ignore().add(gitignoreContent);
  return (file: string, rootDir: string): boolean => {
    const relative = path.relative(rootDir, file);
    return !ig.ignores(relative);
  };
};

export const createPassThroughFilter = (): GitignoreFilter => () => true;

export const loadAndCreateGitignoreFilter = async (
  rootDir: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<Result<GitignoreFilter>> => {
  try {
    const content = await loadGitignore(rootDir, fs);
    if (!content) return Ok(createPassThroughFilter());
    return Ok(createGitignoreFilter(content));
  } catch (error) {
    return Err(
      new Error(`Failed to load .gitignore: ${describeError(error)}`)
    );
  }
};

const addAncestorDirectories = (
  filePath: string,
  rootDir: string,
  dirs: Set<string>
): void => {
  const rootWithSep = rootDir.endsWith(path.sep) ? rootDir : rootDir + path.sep;
  let current = path.dirname(filePath);

  while (current === rootDir || current.startsWith(rootWithSep)) {
    dirs.add(current);
    if (current === rootDir) break;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
};

const collectAncestorDirectories = (
  rootDir: string,
  filePaths: ReadonlyArray<string>
): ReadonlySet<string> => {
  const dirs = new Set<string>([rootDir]);
  for (const filePath of filePaths) {
    addAncestorDirectories(filePath, rootDir, dirs);
  }
  return dirs;
};

const loadIgnoreFiles = async (
  dirs: ReadonlySet<string>,
  fs: FileSystemPort
): Promise<ReadonlyArray<{ readonly dir: string; readonly ig: Ignore }>> => {
  const result: { dir: string; ig: Ignore }[] = [];
  for (const dir of dirs) {
    const content = await loadGitignore(dir, fs);
    if (content) result.push({ dir, ig: ignore().add(content) });
  }
  return result;
};

export const loadAllGitignoreFilters = async (
  rootDir: string,
  filePaths: ReadonlyArray<string>,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<Result<GitignoreFilter>> => {
  try {
    const dirsToCheck = collectAncestorDirectories(rootDir, filePaths);
    const dirFilters: ReadonlyArray<{
      readonly dir: string;
      readonly ig: Ignore;
    }> = await loadIgnoreFiles(dirsToCheck, fs);

    if (dirFilters.length === 0) return Ok(createPassThroughFilter());

    const compositeFilter: GitignoreFilter = (filePath: string): boolean => {
      for (const { dir, ig } of dirFilters) {
        const rel = path.relative(dir, filePath).replace(/\\/g, '/');
        if (!rel.startsWith('..') && !path.isAbsolute(rel) && ig.ignores(rel)) {
          return false;
        }
      }
      return true;
    };
    return Ok(compositeFilter);
  } catch (error) {
    return Err(
      new Error(`Failed to load gitignore filters: ${describeError(error)}`)
    );
  }
};
