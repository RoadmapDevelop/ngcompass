/**
 * @fileoverview TypeScript program import graph, external dependency, and barrel file builders.
 */
import * as path from 'node:path';
import ts from 'typescript';
import { debug, type ImportGraphResult } from '../../../core/index.js';

export type { ImportGraphResult };

export function normalizeTsPath(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

function normaliseDir(dir: string): string {
  return dir.endsWith(path.sep) ? dir : dir + path.sep;
}

export function buildProjectFileSet(
  files: ReadonlyArray<string>,
  rootDir: string,
  program: ts.Program
): Set<string> {
  const set = new Set<string>();

  for (const file of files) {
    set.add(normalizeTsPath(path.resolve(rootDir, file)));
  }

  const normRoot = normalizeTsPath(normaliseDir(rootDir));
  for (const sf of program.getSourceFiles()) {
    if (!sf.isDeclarationFile && sf.fileName.startsWith(normRoot)) {
      set.add(sf.fileName);
    }
  }

  return set;
}

interface ImportGraphBuildContext {
  readonly compilerOptions: ts.CompilerOptions;
  readonly resolutionCache: ts.ModuleResolutionCache;
  readonly projectFileSet: ReadonlySet<string>;
  readonly importGraph: Map<string, Set<string>>;
  readonly reverseImportGraph: Map<string, Set<string>>;
  readonly externalDeps: Map<string, Set<string>>;
}

function addMapSetEntry(
  map: Map<string, Set<string>>,
  key: string,
  value: string
): void {
  let set = map.get(key);
  if (!set) {
    set = new Set();
    map.set(key, set);
  }
  set.add(value);
}

function recordSpecifierEdge(
  ctx: ImportGraphBuildContext,
  fromFile: string,
  specifier: string
): void {
  const resolved = ts.resolveModuleName(
    specifier,
    fromFile,
    ctx.compilerOptions,
    ts.sys,
    ctx.resolutionCache
  );
  const toFile = resolved.resolvedModule?.resolvedFileName;

  if (toFile && ctx.projectFileSet.has(toFile)) {
    ctx.importGraph.get(fromFile)!.add(toFile);
    addMapSetEntry(ctx.reverseImportGraph, toFile, fromFile);
    return;
  }

  const pkgName = extractPackageName(specifier);
  if (pkgName) addMapSetEntry(ctx.externalDeps, fromFile, pkgName);
}

function createImportGraphContext(
  program: ts.Program,
  projectFileSet: ReadonlySet<string>
): ImportGraphBuildContext {
  const compilerOptions = program.getCompilerOptions();
  const importGraph = new Map<string, Set<string>>();
  const reverseImportGraph = new Map<string, Set<string>>();
  for (const file of projectFileSet) {
    importGraph.set(file, new Set());
    reverseImportGraph.set(file, new Set());
  }
  return {
    compilerOptions,
    resolutionCache: ts.createModuleResolutionCache(
      program.getCurrentDirectory(),
      ts.sys.useCaseSensitiveFileNames
        ? (fileName) => fileName
        : (fileName) => fileName.toLowerCase(),
      compilerOptions
    ),
    projectFileSet,
    importGraph,
    reverseImportGraph,
    externalDeps: new Map(),
  };
}

export function buildImportGraphs(
  program: ts.Program,
  projectFileSet: Set<string>
): {
  importGraph: Map<string, Set<string>>;
  reverseImportGraph: Map<string, Set<string>>;
  externalDeps: Map<string, Set<string>>;
} {
  const ctx = createImportGraphContext(program, projectFileSet);

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile || !projectFileSet.has(sourceFile.fileName)) {
      continue;
    }
    for (const specifier of collectModuleSpecifiers(sourceFile)) {
      recordSpecifierEdge(ctx, sourceFile.fileName, specifier);
    }
  }

  return {
    importGraph: ctx.importGraph,
    reverseImportGraph: ctx.reverseImportGraph,
    externalDeps: ctx.externalDeps,
  };
}

export function detectBarrelFiles(
  program: ts.Program,
  projectFileSet: Set<string>
): Set<string> {
  const barrelFiles = new Set<string>();

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!projectFileSet.has(sourceFile.fileName)) continue;

    const { statements } = sourceFile;
    if (statements.length === 0) continue;

    const isBarrel = statements.every(
      (stmt) => ts.isExportDeclaration(stmt) && stmt.moduleSpecifier != null
    );
    if (isBarrel) {
      barrelFiles.add(sourceFile.fileName);
    }
  }

  return barrelFiles;
}

export function countEdges(graph: Map<string, Set<string>>): number {
  let count = 0;
  for (const edges of graph.values()) count += edges.size;
  return count;
}

export function buildImportGraphOnly(
  program: ts.Program,
  files: ReadonlyArray<string>,
  rootDir: string
): ImportGraphResult {
  const start = performance.now();
  const projectFileSet = buildProjectFileSet(files, rootDir, program);
  const { importGraph } = buildImportGraphs(program, projectFileSet);
  debug(
    'engine',
    `Import-graph-only built in ${(performance.now() - start).toFixed(2)}ms` +
      ` — ${projectFileSet.size} files, ${countEdges(importGraph)} edges`
  );
  return { importGraph, projectFiles: projectFileSet, rootDir };
}

function collectModuleSpecifiers(sourceFile: ts.SourceFile): string[] {
  const specifiers: string[] = [];

  function visit(node: ts.Node): void {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text);
      return;
    }

    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text);
      return;
    }

    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      specifiers.push(node.arguments[0].text);
    }

    ts.forEachChild(node, visit);
  }

  ts.forEachChild(sourceFile, visit);
  return specifiers;
}

function extractPackageName(specifier: string): string | null {
  if (specifier.startsWith('.') || path.isAbsolute(specifier)) return null;

  if (specifier.startsWith('@')) {
    const scopeSlash = specifier.indexOf('/', 1);
    if (scopeSlash === -1) return null;

    const nameSlash = specifier.indexOf('/', scopeSlash + 1);
    return nameSlash === -1 ? specifier : specifier.slice(0, nameSlash);
  }

  const slash = specifier.indexOf('/');
  return slash === -1 ? specifier : specifier.slice(0, slash);
}
