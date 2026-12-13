import {
  createMemoryFileSystemPort,
  type FileSystemPort,
} from '../../../core/index.js';
import path from 'node:path';

const TEMPLATE_URL_RE = /templateUrl\s*:\s*['"`]([^'"`\n]+)['"`]/;
const STYLE_URL_RE = /\bstyleUrl(?!s)\s*:\s*['"`]([^'"`\n]+)['"`]/;
const STYLE_URLS_RE = /\bstyleUrls\s*:\s*\[([^\]]+)\]/;
const STYLE_STR_RE = /['"`]([^'"`\n]+\.(?:css|scss|sass|less))['"`]/g;

export interface DecoratorRefOptions {
  readonly fileSet?: Set<string>;
  readonly fs?: FileSystemPort;
}

type DecoratorRefArgs =
  | readonly [options?: DecoratorRefOptions]
  | readonly [fileSet?: Set<string>, fs?: FileSystemPort];

function resolveDecoratorRefOptions(args: DecoratorRefArgs): {
  readonly fileSet?: Set<string>;
  readonly fs: FileSystemPort;
} {
  const [first, second] = args;
  if (first !== undefined && !(first instanceof Set)) {
    return {
      fileSet: first.fileSet,
      fs: first.fs ?? createMemoryFileSystemPort(),
    };
  }
  return {
    fileSet: first,
    fs: second ?? createMemoryFileSystemPort(),
  };
}

function pushIfAllowed(
  results: string[],
  resolved: string,
  fileSet?: Set<string>
): void {
  if (!fileSet || fileSet.has(resolved)) {
    results.push(resolved);
  }
}

function collectStyleArrayUrls(
  arrayBody: string,
  dir: string,
  fileSet?: Set<string>
): string[] {
  const results: string[] = [];
  STYLE_STR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = STYLE_STR_RE.exec(arrayBody)) !== null) {
    pushIfAllowed(results, path.resolve(dir, m[1]), fileSet);
  }
  return results;
}

export async function extractTemplateUrl(
  tsPath: string,
  dir: string,
  options?: DecoratorRefOptions
): Promise<string | undefined>;
export async function extractTemplateUrl(
  tsPath: string,
  dir: string,
  fileSet?: Set<string>,
  fs?: FileSystemPort
): Promise<string | undefined>;
export async function extractTemplateUrl(
  tsPath: string,
  dir: string,
  ...args: DecoratorRefArgs
): Promise<string | undefined> {
  const { fileSet, fs } = resolveDecoratorRefOptions(args);
  try {
    const content = await fs.readFile(tsPath);
    const match = TEMPLATE_URL_RE.exec(content);
    if (!match) return undefined;
    const resolved = path.resolve(dir, match[1]);
    if (fileSet && !fileSet.has(resolved)) return undefined;
    return resolved;
  } catch {
    return undefined;
  }
}

export async function extractStyleUrls(
  tsPath: string,
  dir: string,
  options?: DecoratorRefOptions
): Promise<string[]>;
export async function extractStyleUrls(
  tsPath: string,
  dir: string,
  fileSet?: Set<string>,
  fs?: FileSystemPort
): Promise<string[]>;
export async function extractStyleUrls(
  tsPath: string,
  dir: string,
  ...args: DecoratorRefArgs
): Promise<string[]> {
  const { fileSet, fs } = resolveDecoratorRefOptions(args);
  try {
    const content = await fs.readFile(tsPath);
    const results: string[] = [];
    const singleMatch = STYLE_URL_RE.exec(content);
    if (singleMatch) {
      pushIfAllowed(results, path.resolve(dir, singleMatch[1]), fileSet);
    }
    const arrayMatch = STYLE_URLS_RE.exec(content);
    if (arrayMatch) {
      results.push(...collectStyleArrayUrls(arrayMatch[1], dir, fileSet));
    }
    return results;
  } catch {
    return [];
  }
}
