import {
  createMemoryFileSystemPort,
  debug,
  type FileSystemPort,
} from '../../core/index.js';
import path from 'node:path';
import { parseTs } from '../../languages/index.js';
import type {
  ImportGraphResult,
  OxcGraphOptions,
} from '../models/index.js';
import {
  compileAliases,
  loadTsconfigAliases,
  normalizeGraphPath,
  resolveSpecifier,
  type ResolutionContext,
} from './tsconfig-alias-resolver.js';

const DEFAULT_CONCURRENCY = 32;
const PROGRESS_BATCH = 100;

interface GraphWorkerContext {
  readonly tsLikeFiles: readonly string[];
  readonly importGraph: Map<string, Set<string>>;
  readonly resolution: ResolutionContext;
  readonly options: OxcGraphOptions;
  readonly fs: FileSystemPort;
}

function collectProjectFiles(
  files: ReadonlyArray<string>,
  rootDir: string
): Set<string> {
  const projectFiles = new Set<string>();
  for (const file of files) {
    projectFiles.add(normalizeGraphPath(path.resolve(rootDir, file)));
  }
  return projectFiles;
}

function collectTsLikeFiles(projectFiles: ReadonlySet<string>): string[] {
  const tsLikeFiles: string[] = [];
  for (const file of projectFiles) {
    if (isTsLike(file)) tsLikeFiles.push(file);
  }
  return tsLikeFiles;
}

async function populateFileEdges(
  file: string,
  ctx: GraphWorkerContext
): Promise<void> {
  const specifiers = await readAndExtractSpecifiers(file, ctx.fs);
  const edges = ctx.importGraph.get(file)!;
  for (const specifier of specifiers) {
    const resolved = resolveSpecifier(specifier, file, ctx.resolution);
    if (resolved && resolved !== file) edges.add(resolved);
  }
}

async function populateImportGraph(ctx: GraphWorkerContext): Promise<void> {
  const total = ctx.tsLikeFiles.length;
  const concurrency = ctx.options.concurrency ?? DEFAULT_CONCURRENCY;
  let cursor = 0;
  let completed = 0;

  const worker = async (): Promise<void> => {
    while (cursor < total) {
      await populateFileEdges(ctx.tsLikeFiles[cursor++], ctx);
      completed++;
      if (ctx.options.onProgress && completed % PROGRESS_BATCH === 0) {
        ctx.options.onProgress(completed, total);
      }
    }
  };

  const workerCount = Math.min(concurrency, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}

export async function buildImportGraphOxc(
  files: ReadonlyArray<string>,
  options: OxcGraphOptions
): Promise<ImportGraphResult> {
  const start = performance.now();
  const projectFiles = collectProjectFiles(files, options.rootDir);
  const { baseUrl, paths } = loadTsconfigAliases(
    options.rootDir,
    options.parserOptions
  );
  const aliases = compileAliases(paths, baseUrl ?? options.rootDir);
  const resolution: ResolutionContext = { projectFiles, aliases, baseUrl };

  const tsLikeFiles = collectTsLikeFiles(projectFiles);
  const importGraph = new Map<string, Set<string>>();
  for (const file of tsLikeFiles) importGraph.set(file, new Set());

  const fs = options.fs ?? createMemoryFileSystemPort();
  await populateImportGraph({ tsLikeFiles, importGraph, resolution, options, fs });

  if (options.onProgress) options.onProgress(tsLikeFiles.length, tsLikeFiles.length);

  debug(
    'engine',
    `Oxc import graph built in ${(performance.now() - start).toFixed(2)}ms` +
      ` — ${tsLikeFiles.length} files, ${countEdges(importGraph)} edges,` +
      ` ${aliases.length} path aliases`
  );

  return { importGraph, projectFiles, rootDir: options.rootDir };
}

async function readAndExtractSpecifiers(
  file: string,
  fs: FileSystemPort
): Promise<string[]> {
  let content: string;
  try {
    content = await fs.readFile(file);
  } catch {
    return [];
  }

  let program: { body?: ReadonlyArray<unknown> };
  try {
    program = parseTs(content, file).program as unknown as {
      body?: ReadonlyArray<unknown>;
    };
  } catch {
    return [];
  }

  const specifiers: string[] = [];
  const body = program.body;
  if (!Array.isArray(body)) return specifiers;

  for (const statement of body) {
    extractSpecifier(statement, specifiers);
  }

  return specifiers;
}

function extractSpecifier(node: unknown, out: string[]): void {
  if (!node || typeof node !== 'object') return;
  const n = node as {
    type?: string;
    source?: { value?: unknown };
    importKind?: string;
    exportKind?: string;
  };

  if (n.importKind === 'type' || n.exportKind === 'type') {
    return;
  }

  if (
    (n.type === 'ImportDeclaration' ||
      n.type === 'ExportNamedDeclaration' ||
      n.type === 'ExportAllDeclaration') &&
    n.source &&
    typeof n.source.value === 'string'
  ) {
    out.push(n.source.value);
  }
}

function isTsLike(file: string): boolean {
  return (
    (file.endsWith('.ts') || file.endsWith('.tsx')) && !file.endsWith('.d.ts')
  );
}

function countEdges(graph: ReadonlyMap<string, ReadonlySet<string>>): number {
  let total = 0;
  for (const set of graph.values()) total += set.size;
  return total;
}
