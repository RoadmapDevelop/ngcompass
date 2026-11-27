/**
 * @fileoverview TypeScript program import graph, external dependency, and barrel file builders.
 */
import * as path from 'node:path';
import ts from 'typescript';
import { debug } from '../../../core/index.js';
export interface ImportGraphResult {
  readonly importGraph: ReadonlyMap<string, ReadonlySet<string>>;
  readonly projectFiles: ReadonlySet<string>;
  readonly rootDir: string;
}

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

export function buildImportGraphs(
  program: ts.Program,
  projectFileSet: Set<string>
): {
  importGraph: Map<string, Set<string>>;
  reverseImportGraph: Map<string, Set<string>>;
  externalDeps: Map<string, Set<string>>;
} {
  const compilerOptions = program.getCompilerOptions();
  const moduleResolutionCache = ts.createModuleResolutionCache(
    program.getCurrentDirectory(),
    ts.sys.useCaseSensitiveFileNames
      ? (fileName) => fileName
      : (fileName) => fileName.toLowerCase(),
    compilerOptions
  );
  const importGraph = new Map<string, Set<string>>();
  const reverseImportGraph = new Map<string, Set<string>>();
  const externalDeps = new Map<string, Set<string>>();

  for (const file of projectFileSet) {
    importGraph.set(file, new Set());
    reverseImportGraph.set(file, new Set());
  }

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!projectFileSet.has(sourceFile.fileName)) continue;

    const fromFile = sourceFile.fileName;
    const moduleSpecifiers = collectModuleSpecifiers(sourceFile);

    for (const specifier of moduleSpecifiers) {
      const resolved = ts.resolveModuleName(
        specifier,
        fromFile,
        compilerOptions,
        ts.sys,
        moduleResolutionCache
      );

      const toFile = resolved.resolvedModule?.resolvedFileName;

      if (toFile && projectFileSet.has(toFile)) {
        importGraph.get(fromFile)!.add(toFile);

        let reverseSet = reverseImportGraph.get(toFile);
        if (!reverseSet) {
          reverseSet = new Set();
          reverseImportGraph.set(toFile, reverseSet);
        }
        reverseSet.add(fromFile);
      } else {
        const pkgName = extractPackageName(specifier);
        if (pkgName) {
          let extSet = externalDeps.get(fromFile);
          if (!extSet) {
            extSet = new Set();
            externalDeps.set(fromFile, extSet);
          }
          extSet.add(pkgName);
        }
      }
    }
  }

  return { importGraph, reverseImportGraph, externalDeps };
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
