/**
 * @fileoverview Shared production source scanner and TypeScript AST import extractor
 * for ARC-03 / ARC-33 single-package structure and architecture CI gates.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ARCH_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(ARCH_DIR, '..', '..');
export const LEGACY_EXCEPTIONS_PATH = path.join(
  ARCH_DIR,
  'legacy-exceptions.json'
);

const EXCLUDED_DIRS = new Set(['node_modules', 'dist', '.turbo', '.git']);

export interface ImportReference {
  readonly specifier: string;
  readonly isDynamic: boolean;
}

export interface SourceFileRecord {
  readonly absolutePath: string;
  readonly relativePath: string;
  readonly fileName: string;
  readonly packageName: string;
  readonly physicalLines: number;
  readonly imports: readonly ImportReference[];
}

export interface OversizedFileException {
  readonly file: string;
  readonly maxLines: number;
  readonly targetTicket: string;
}

export interface GrabBagException {
  readonly file: string;
  readonly targetTicket: string;
}

export interface ForbiddenImportException {
  readonly file: string;
  readonly specifier: string;
  readonly targetTicket: string;
}

export interface LegacyCycleException {
  readonly cycle: string;
  readonly targetTicket: string;
}

export interface LegacyExceptionsManifest {
  readonly oversizedFiles: readonly OversizedFileException[];
  readonly grabBagFiles: readonly GrabBagException[];
  readonly forbiddenImports: readonly ForbiddenImportException[];
  readonly legacyCycles: readonly LegacyCycleException[];
}

export function toPosixPath(value: string): string {
  return value.split(path.sep).join('/');
}

/**
 * Resolves the canonical single-package module name for a repo-relative `src/` path.
 * - `src/frameworks/<adapter>/...` -> `frameworks/<adapter>`
 * - `src/<module>/...` -> `<module>`
 * - `src/<file>.ts` -> `root`
 */
export function resolveModuleName(relativePath: string): string {
  const normalized = toPosixPath(relativePath);
  if (!normalized.startsWith('src/')) return 'unknown';
  const segments = normalized.slice('src/'.length).split('/');
  if (segments.length <= 1) return 'root';
  if (segments[0] === 'frameworks' && segments.length >= 3) {
    return `frameworks/${segments[1]}`;
  }
  return segments[0] ?? 'root';
}

/**
 * Returns the canonical public barrel path for a given module name.
 */
export function getModuleEntryPoint(moduleName: string): string {
  if (moduleName === 'root') return 'src/index.ts';
  return `src/${moduleName}/index.ts`;
}

function extractImportsFromSource(
  filePath: string,
  content: string
): readonly ImportReference[] {
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true
  );
  const seen = new Map<string, ImportReference>();

  const record = (specifier: string, isDynamic: boolean): void => {
    const key = `${specifier}|${isDynamic ? '1' : '0'}`;
    if (!seen.has(key)) {
      seen.set(key, { specifier, isDynamic });
    }
  };

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      record(node.moduleSpecifier.text, false);
    } else if (
      ts.isCallExpression(node) &&
      node.arguments.length > 0 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      const exprText = node.expression.getText(sourceFile);
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        exprText === 'require' ||
        exprText === 'require.resolve'
      ) {
        record(node.arguments[0].text, true);
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return [...seen.values()];
}

function walkDirectory(
  dir: string,
  onFile: (fullPath: string, fileName: string) => void,
  onDir?: (fullPath: string, dirName: string) => void
): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      onDir?.(fullPath, entry.name);
      walkDirectory(fullPath, onFile, onDir);
    } else if (entry.isFile()) {
      onFile(fullPath, entry.name);
    }
  }
}

/**
 * Collects all handwritten production TypeScript files under root `src/`.
 */
export function collectProductionSourceFiles(): readonly SourceFileRecord[] {
  const files: SourceFileRecord[] = [];
  const rootSrc = path.join(REPO_ROOT, 'src');
  if (!existsSync(rootSrc)) return files;

  walkDirectory(rootSrc, (fullPath, fileName) => {
    if (!fileName.endsWith('.ts') || fileName.endsWith('.d.ts')) return;
    const content = readFileSync(fullPath, 'utf8');
    const relativePath = toPosixPath(path.relative(REPO_ROOT, fullPath));
    files.push({
      absolutePath: fullPath,
      relativePath,
      fileName,
      packageName: resolveModuleName(relativePath),
      physicalLines: content.split(/\r?\n/).length,
      imports: extractImportsFromSource(fullPath, content),
    });
  });

  return files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

/**
 * Collects all directory paths inside production `src/` for structural checks.
 */
export function collectProductionDirectories(): readonly string[] {
  const dirs: string[] = [];
  const rootSrc = path.join(REPO_ROOT, 'src');
  if (!existsSync(rootSrc)) return dirs;

  walkDirectory(
    rootSrc,
    () => undefined,
    (fullPath) => {
      dirs.push(toPosixPath(path.relative(REPO_ROOT, fullPath)));
    }
  );
  return dirs.sort();
}

/**
 * Loads the legacy exception manifest for ARC-03 checks (target: all arrays empty).
 */
export function loadLegacyExceptions(): LegacyExceptionsManifest {
  const raw = readFileSync(LEGACY_EXCEPTIONS_PATH, 'utf8');
  return JSON.parse(raw) as LegacyExceptionsManifest;
}
