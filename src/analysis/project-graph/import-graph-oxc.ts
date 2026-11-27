import { createMemoryFileSystemPort } from '../../core/index.js';
import path from 'node:path';
import { debug, type FileSystemPort } from '../../core/index.js';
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

export async function buildImportGraphOxc(
  files: ReadonlyArray<string>,
  options: OxcGraphOptions
): Promise<ImportGraphResult> {
  const start = performance.now();

  const projectFiles = new Set<string>();
  for (const f of files) {
    projectFiles.add(normalizeGraphPath(path.resolve(options.rootDir, f)));
  }

  const { baseUrl, paths } = loadTsconfigAliases(
    options.rootDir,
    options.parserOptions
  );
  const aliases = compileAliases(paths, baseUrl ?? options.rootDir);
  const resolution: ResolutionContext = { projectFiles, aliases, baseUrl };

  const tsLikeFiles: string[] = [];
  for (const file of projectFiles) {
    if (isTsLike(file)) tsLikeFiles.push(file);
  }

  const importGraph = new Map<string, Set<string>>();
  for (const file of tsLikeFiles) importGraph.set(file, new Set());

  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const fs = options.fs ?? createMemoryFileSystemPort();
  let cursor = 0;
  let completed = 0;
  const total = tsLikeFiles.length;

  const worker = async (): Promise<void> => {
    while (true) {
      const idx = cursor++;
      if (idx >= total) return;
      const file = tsLikeFiles[idx];

      const specifiers = await readAndExtractSpecifiers(file, fs);
      const edges = importGraph.get(file)!;
      for (const specifier of specifiers) {
        const resolved = resolveSpecifier(specifier, file, resolution);
        if (resolved && resolved !== file) edges.add(resolved);
      }

      completed++;
      if (options.onProgress && completed % PROGRESS_BATCH === 0) {
        options.onProgress(completed, total);
      }
    }
  };

  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(concurrency, total); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  if (options.onProgress) options.onProgress(total, total);

  debug(
    'engine',
    `Oxc import graph built in ${(performance.now() - start).toFixed(2)}ms` +
      ` — ${total} files, ${countEdges(importGraph)} edges,` +
      ` ${aliases.length} path aliases`
  );

  return {
    importGraph,
    projectFiles,
    rootDir: options.rootDir,
  };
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
