import {
  createMemoryFileSystemPort,
  debug,
  type FileSystemPort,
} from '../../../core/index.js';
import path from 'node:path';
import { describeError } from './error-message.js';
import type { ExpandedPatterns } from '../models/index.js';

export interface TsConfigPatterns {
  readonly include: ReadonlyArray<string>;
  readonly exclude: ReadonlyArray<string>;
}

const parseTsConfigPatterns = (
  raw: string,
  tsConfigPath: string,
  rootDir: string
): TsConfigPatterns => {
  const stripped = raw
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const config = JSON.parse(stripped) as {
    include?: string[];
    exclude?: string[];
    files?: string[];
  };
  const configDir = path.dirname(path.resolve(tsConfigPath));
  const toRootRelative = (p: string): string =>
    path.relative(rootDir, path.resolve(configDir, p)).replace(/\\/g, '/');

  const include: string[] = [];
  const exclude: string[] = [];
  if (Array.isArray(config.include)) {
    include.push(...config.include.map(toRootRelative));
  }
  if (Array.isArray(config.files)) {
    include.push(...config.files.map(toRootRelative));
  }
  if (Array.isArray(config.exclude)) {
    exclude.push(...config.exclude.map(toRootRelative));
  }
  return { include, exclude };
};

export const loadTsConfigPatterns = async (
  tsConfigPath: string,
  rootDir: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<TsConfigPatterns | null> => {
  try {
    const raw = await fs.readFile(tsConfigPath);
    return parseTsConfigPatterns(raw, tsConfigPath, rootDir);
  } catch (err) {
    debug(
      'scanner',
      `Failed to load tsconfig patterns from ${tsConfigPath}: ${describeError(err)}`
    );
    return null;
  }
};

export const mergeTsConfigPatterns = (
  patterns: ExpandedPatterns,
  tsPatterns: TsConfigPatterns
): ExpandedPatterns => ({
  include:
    tsPatterns.include.length > 0
      ? [...patterns.include, ...tsPatterns.include]
      : patterns.include,
  ignore:
    tsPatterns.exclude.length > 0
      ? [...patterns.ignore, ...tsPatterns.exclude]
      : patterns.ignore,
});
