import path from 'node:path';
import {
  createMemoryFileSystemPort,
  debug,
  type FileSystemPort,
} from '../../../core/index.js';
import {
  extractStyleUrls,
  extractTemplateUrl,
} from './decorator-references.js';
import { getBaseName, isComponentFile } from '../file-type.js';
import type { FileInput, TaskInputs } from '../models/index.js';

const STYLE_EXTENSIONS = ['.css', '.scss', '.sass', '.less'] as const;

export interface DiscoverResourcesInput {
  readonly tsFilePath: string;
  readonly needsTsAst: boolean;
  readonly needsHtmlAst: boolean;
  readonly needsCssAst: boolean;
  readonly needsSpecAst: boolean;
  readonly directoryCache?: Map<string, string[]>;
  readonly fs?: FileSystemPort;
}

export interface ResourceLookupOptions {
  readonly directoryCache?: Map<string, string[]>;
  readonly fs?: FileSystemPort;
}

interface DirectoryLookup {
  readonly dir: string;
  readonly baseName: string;
  readonly files: ReadonlyArray<string>;
}

export const discoverResources = async (
  input: DiscoverResourcesInput
): Promise<TaskInputs> => {
  const fs = input.fs ?? createMemoryFileSystemPort();
  const dir = path.dirname(input.tsFilePath);
  const baseName = getBaseName(input.tsFilePath);
  const files = await listDirectory(dir, input.directoryCache, fs);
  const lookup: DirectoryLookup = { dir, baseName, files };

  const typescript: FileInput = buildFileInput(input.tsFilePath, input.needsTsAst);

  let template = findTemplateFile(lookup, input.needsHtmlAst);
  if (!template) {
    const extracted = await extractTemplateUrl(input.tsFilePath, dir, { fs });
    if (extracted) template = buildFileInput(extracted, input.needsHtmlAst);
  }

  let styles = findStyleFiles(input.tsFilePath, lookup, input.needsCssAst);
  if (styles.length === 0 && isComponentFile(input.tsFilePath)) {
    const extracted = await extractStyleUrls(input.tsFilePath, dir, { fs });
    styles = extracted.map((p) => buildFileInput(p, input.needsCssAst));
  }

  const spec = findSpecFile(lookup, input.needsSpecAst);

  return {
    typescript,
    template,
    styles: styles.length > 0 ? styles : undefined,
    spec,
  };
};

export const resourceExists = async (
  tsFilePath: string,
  resourceType: 'template' | 'style' | 'spec',
  options: ResourceLookupOptions = {}
): Promise<boolean> => {
  const baseName = getBaseName(tsFilePath);
  const files = await listDirectory(
    path.dirname(tsFilePath),
    options.directoryCache,
    options.fs ?? createMemoryFileSystemPort()
  );

  if (resourceType === 'template') return hasTemplateFile(baseName, files);
  if (resourceType === 'style') {
    if (!isComponentFile(tsFilePath)) return false;
    return hasAnyStyleFile(baseName, files);
  }
  return hasSpecFile(baseName, files);
};

export const getStyleFiles = async (
  tsFilePath: string,
  directoryCache?: Map<string, string[]>,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<ReadonlyArray<string>> => {
  if (!isComponentFile(tsFilePath)) return [];

  const dir = path.dirname(tsFilePath);
  const baseName = getBaseName(tsFilePath);
  const files = await listDirectory(dir, directoryCache, fs);

  return STYLE_EXTENSIONS.flatMap((ext) => {
    const name = styleFileName(baseName, ext);
    return files.includes(name) ? [path.join(dir, name)] : [];
  });
};

export const getTemplateFile = async (
  tsFilePath: string,
  directoryCache?: Map<string, string[]>,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string | null> => {
  if (!isComponentFile(tsFilePath)) return null;
  const dir = path.dirname(tsFilePath);
  const baseName = getBaseName(tsFilePath);
  const files = await listDirectory(dir, directoryCache, fs);
  const name = templateFileName(baseName);
  return files.includes(name) ? path.join(dir, name) : null;
};

export const getSpecFile = async (
  tsFilePath: string,
  directoryCache?: Map<string, string[]>,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string | null> => {
  const dir = path.dirname(tsFilePath);
  const baseName = getBaseName(tsFilePath);
  const files = await listDirectory(dir, directoryCache, fs);
  const name = specFileName(baseName);
  return files.includes(name) ? path.join(dir, name) : null;
};

const listDirectory = async (
  dir: string,
  directoryCache?: Map<string, string[]>,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string[]> => {
  const cached = directoryCache?.get(dir);
  if (cached) return cached;
  try {
    const files = [...(await fs.readdir(dir))];
    directoryCache?.set(dir, files);
    return files;
  } catch (error) {
    debug(
      'planner',
      `Failed to read directory: ${dir}. Error: ${error instanceof Error ? error.message : String(error)}`
    );
    return [];
  }
};

const buildFileInput = (filePath: string, needsAst: boolean): FileInput => ({
  path: filePath,
  needsAst,
  hash: '',
});

const templateFileName = (baseName: string): string =>
  `${baseName}.component.html`;
const styleFileName = (baseName: string, ext: string): string =>
  `${baseName}.component${ext}`;
const specFileName = (baseName: string): string => `${baseName}.spec.ts`;

const hasTemplateFile = (
  baseName: string,
  files: ReadonlyArray<string>
): boolean => files.includes(templateFileName(baseName));

const hasAnyStyleFile = (
  baseName: string,
  files: ReadonlyArray<string>
): boolean =>
  STYLE_EXTENSIONS.some((ext) => files.includes(styleFileName(baseName, ext)));

const hasSpecFile = (baseName: string, files: ReadonlyArray<string>): boolean =>
  files.includes(specFileName(baseName));

const findTemplateFile = (
  lookup: DirectoryLookup,
  needsAst: boolean
): FileInput | undefined => {
  const name = templateFileName(lookup.baseName);
  return lookup.files.includes(name)
    ? buildFileInput(path.join(lookup.dir, name), needsAst)
    : undefined;
};

const findStyleFiles = (
  tsFilePath: string,
  lookup: DirectoryLookup,
  needsAst: boolean
): FileInput[] => {
  if (!isComponentFile(tsFilePath)) return [];
  const styles: FileInput[] = [];
  for (const ext of STYLE_EXTENSIONS) {
    const name = styleFileName(lookup.baseName, ext);
    if (lookup.files.includes(name)) {
      styles.push(buildFileInput(path.join(lookup.dir, name), needsAst));
    }
  }
  return styles;
};

const findSpecFile = (
  lookup: DirectoryLookup,
  needsAst: boolean
): FileInput | undefined => {
  const name = specFileName(lookup.baseName);
  return lookup.files.includes(name)
    ? buildFileInput(path.join(lookup.dir, name), needsAst)
    : undefined;
};
