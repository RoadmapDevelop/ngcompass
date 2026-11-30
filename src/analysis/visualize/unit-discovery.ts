import {
  createMemoryFileSystemPort,
  debug,
  type FileSystemPort,
} from '../../core/index.js';
import path from 'node:path';
import { extractStyleUrls, extractTemplateUrl } from '../planning/index.js';
import type { DiscoveredFile } from '../models/index.js';

const SPEC_SUFFIX = '.spec';
const TEMPLATE_EXTENSION = '.html';
const STYLE_EXTENSIONS: readonly string[] = ['.scss', '.css', '.sass', '.less'];
const TS_EXTENSIONS: readonly string[] = ['.ts', '.tsx', '.mts', '.cts'];

const INLINE_TEMPLATE_RE = /\btemplate\s*:\s*`([\s\S]*?)`/;
const INLINE_STYLES_RE = /\bstyles\s*:\s*\[?\s*`([\s\S]*?)`/;

async function readIfPresent(
  filePath: string,
  fs: FileSystemPort
): Promise<string | null> {
  try {
    return await fs.readFile(filePath);
  } catch (error: unknown) {
    debug('engine', `Visualize could not read ${filePath}: ${String(error)}`);
    return null;
  }
}

async function exists(filePath: string, fs: FileSystemPort): Promise<boolean> {
  try {
    return await fs.exists(filePath);
  } catch (error: unknown) {
    debug('engine', `Visualize found no file at ${filePath}: ${String(error)}`);
    return false;
  }
}

function stripExtension(filePath: string): string {
  return filePath.slice(0, filePath.length - path.extname(filePath).length);
}

async function resolveSpecAnchor(
  inputFile: string,
  withoutExtension: string,
  fs: FileSystemPort
): Promise<string> {
  if (!withoutExtension.endsWith(SPEC_SUFFIX)) return inputFile;
  const extension = path.extname(inputFile).toLowerCase();
  const anchor = withoutExtension.slice(0, -SPEC_SUFFIX.length) + extension;
  return (await exists(anchor, fs)) ? anchor : inputFile;
}

async function findTsAnchor(
  withoutExtension: string,
  fs: FileSystemPort
): Promise<string | null> {
  for (const candidate of TS_EXTENSIONS) {
    const anchor = withoutExtension + candidate;
    if (await exists(anchor, fs)) return anchor;
  }
  return null;
}

export async function resolveEntryFile(
  inputFile: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string> {
  const extension = path.extname(inputFile).toLowerCase();
  const withoutExtension = stripExtension(inputFile);

  if (TS_EXTENSIONS.includes(extension)) {
    return resolveSpecAnchor(inputFile, withoutExtension, fs);
  }

  if (extension === TEMPLATE_EXTENSION || STYLE_EXTENSIONS.includes(extension)) {
    return (await findTsAnchor(withoutExtension, fs)) ?? inputFile;
  }

  return inputFile;
}

async function fromDeclaredPath(
  declared: string,
  fs: FileSystemPort
): Promise<DiscoveredFile> {
  const content = await readIfPresent(declared, fs);
  if (content === null) {
    return { filePath: declared, status: 'declared-missing', content: null };
  }
  return { filePath: declared, status: 'parsed', content };
}

async function fromConvention(
  candidate: string,
  fs: FileSystemPort
): Promise<DiscoveredFile> {
  const content = await readIfPresent(candidate, fs);
  if (content === null) {
    return { filePath: null, status: 'absent', content: null };
  }
  return { filePath: candidate, status: 'parsed', content };
}

function inlineMatch(source: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(source);
  return match ? match[1] : undefined;
}

export async function discoverTemplate(
  entryFile: string,
  entrySource: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<DiscoveredFile> {
  const directory = path.dirname(entryFile);
  const declared = await extractTemplateUrl(entryFile, directory, undefined, fs);
  if (declared) return fromDeclaredPath(declared, fs);

  const inline = inlineMatch(entrySource, INLINE_TEMPLATE_RE);
  if (inline !== undefined) {
    return { filePath: null, status: 'inline', content: inline };
  }

  return fromConvention(stripExtension(entryFile) + TEMPLATE_EXTENSION, fs);
}

export async function discoverStyles(
  entryFile: string,
  entrySource: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<readonly DiscoveredFile[]> {
  const directory = path.dirname(entryFile);
  const declared = await extractStyleUrls(entryFile, directory, undefined, fs);
  if (declared.length > 0) {
    return Promise.all(declared.map((filePath) => fromDeclaredPath(filePath, fs)));
  }

  const inline = inlineMatch(entrySource, INLINE_STYLES_RE);
  if (inline !== undefined) {
    return [{ filePath: null, status: 'inline', content: inline }];
  }

  const base = stripExtension(entryFile);
  for (const extension of STYLE_EXTENSIONS) {
    const found = await fromConvention(base + extension, fs);
    if (found.status === 'parsed') return [found];
  }

  return [];
}

export async function discoverSpec(
  entryFile: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<DiscoveredFile> {
  const extension = path.extname(entryFile);
  const candidate = stripExtension(entryFile) + SPEC_SUFFIX + extension;
  return fromConvention(candidate, fs);
}
