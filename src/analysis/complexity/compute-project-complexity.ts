import {
  createMemoryFileSystemPort,
  debug,
  Locator,
  type FileSystemPort,
} from '../../core/index.js';
import path from 'node:path';
import { parseTs } from '../../languages/index.js';
import { computeFileComplexity } from './complexity-analyzer.js';
import type {
  FileComplexity,
  ProjectComplexityOptions,
} from '../models/index.js';

const DEFAULT_CONCURRENCY = 32;
const PROGRESS_BATCH = 100;
const TS_LIKE_EXTENSIONS: ReadonlySet<string> = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
]);

function isTsLike(file: string): boolean {
  return TS_LIKE_EXTENSIONS.has(path.extname(file).toLowerCase());
}

function toRelative(file: string, rootDir: string): string {
  const relative = path.relative(rootDir, file);
  return (relative || file).replace(/\\/g, '/');
}

async function analyzeFile(
  file: string,
  rootDir: string,
  fs: FileSystemPort
): Promise<FileComplexity | null> {
  let content: string;
  try {
    content = await fs.readFile(file);
  } catch (error: unknown) {
    debug('engine', `Complexity skipped unreadable file ${file}: ${String(error)}`);
    return null;
  }

  try {
    const { program } = parseTs(content, file);
    const functions = computeFileComplexity(program, new Locator(content));
    if (functions.length === 0) return null;
    return { filePath: toRelative(file, rootDir), functions };
  } catch (error: unknown) {
    debug('engine', `Complexity skipped unparseable file ${file}: ${String(error)}`);
    return null;
  }
}

function collectTsLikeFiles(
  files: readonly string[],
  rootDir: string
): string[] {
  const tsLikeFiles: string[] = [];
  for (const file of files) {
    if (isTsLike(file)) tsLikeFiles.push(path.resolve(rootDir, file));
  }
  return tsLikeFiles;
}

async function runComplexityPool(
  tsLikeFiles: readonly string[],
  options: ProjectComplexityOptions,
  fs: FileSystemPort
): Promise<FileComplexity[]> {
  const total = tsLikeFiles.length;
  const results: FileComplexity[] = [];
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  let cursor = 0;
  let completed = 0;

  const worker = async (): Promise<void> => {
    while (cursor < total) {
      const fileResult = await analyzeFile(tsLikeFiles[cursor++], options.rootDir, fs);
      if (fileResult) results.push(fileResult);
      completed++;
      if (options.onProgress && completed % PROGRESS_BATCH === 0) {
        options.onProgress(completed, total);
      }
    }
  };

  const workerCount = Math.min(concurrency, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

export async function computeProjectComplexity(
  files: readonly string[],
  options: ProjectComplexityOptions
): Promise<readonly FileComplexity[]> {
  const start = performance.now();
  const fs = options.fs ?? createMemoryFileSystemPort();
  const tsLikeFiles = collectTsLikeFiles(files, options.rootDir);
  const results = await runComplexityPool(tsLikeFiles, options, fs);

  if (options.onProgress) options.onProgress(tsLikeFiles.length, tsLikeFiles.length);

  debug(
    'engine',
    `Complexity computed in ${(performance.now() - start).toFixed(2)}ms` +
      ` — ${tsLikeFiles.length} files, ${results.length} with functions`
  );

  return results;
}
