/**
 * @fileoverview TypeScript tsconfig path-alias loading and module-specifier
 * resolution for the Oxc import graph builder (ARC-23).
 */
import path from 'node:path';
import ts from 'typescript';
import type { ParserOptions } from '../../core/index.js';

export interface AliasTarget {
  readonly raw: string;
  readonly prefix: string;
  readonly suffix: string;
  readonly hasWildcard: boolean;
}

export interface AliasEntry {
  readonly prefix: string;
  readonly suffix: string;
  readonly hasWildcard: boolean;
  readonly baseDir: string;
  readonly targets: ReadonlyArray<AliasTarget>;
}

export interface ResolutionContext {
  readonly projectFiles: ReadonlySet<string>;
  readonly aliases: ReadonlyArray<AliasEntry>;
  readonly baseUrl: string | undefined;
}

const EXTENSIONS: ReadonlyArray<string> = ['.ts', '.tsx', '.d.ts'];

export function normalizeGraphPath(p: string): string {
  return p.replace(/\\/g, '/');
}

export function loadTsconfigAliases(
  rootDir: string,
  parserOptions: ParserOptions | undefined
): { baseUrl: string | undefined; paths: Record<string, string[]> } {
  const tsconfigRootDir = parserOptions?.tsconfigRootDir
    ? path.resolve(rootDir, parserOptions.tsconfigRootDir)
    : rootDir;
  const configPath = parserOptions?.project
    ? path.resolve(tsconfigRootDir, parserOptions.project)
    : ts.findConfigFile(tsconfigRootDir, ts.sys.fileExists, 'tsconfig.json');

  if (!configPath) return { baseUrl: undefined, paths: {} };

  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  if (configFile.error) return { baseUrl: undefined, paths: {} };

  const parsed = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    tsconfigRootDir
  );

  const compilerOptions = parsed.options;
  const baseUrl = compilerOptions.baseUrl
    ? normalizeGraphPath(path.resolve(compilerOptions.baseUrl))
    : undefined;
  const paths = (compilerOptions.paths ?? {}) as Record<string, string[]>;

  return { baseUrl, paths };
}

export function compileAliases(
  paths: Record<string, string[]>,
  baseDir: string
): AliasEntry[] {
  const entries: AliasEntry[] = [];

  for (const pattern of Object.keys(paths)) {
    const targets = paths[pattern];
    if (!Array.isArray(targets) || targets.length === 0) continue;

    const wildcardIdx = pattern.indexOf('*');
    const hasWildcard = wildcardIdx !== -1;
    const prefix = hasWildcard ? pattern.slice(0, wildcardIdx) : pattern;
    const suffix = hasWildcard ? pattern.slice(wildcardIdx + 1) : '';

    const compiledTargets = targets.map((t) => {
      const tWildcardIdx = t.indexOf('*');
      const tHasWildcard = tWildcardIdx !== -1;
      return {
        raw: t,
        prefix: tHasWildcard ? t.slice(0, tWildcardIdx) : t,
        suffix: tHasWildcard ? t.slice(tWildcardIdx + 1) : '',
        hasWildcard: tHasWildcard,
      };
    });

    entries.push({
      prefix,
      suffix,
      hasWildcard,
      baseDir,
      targets: compiledTargets,
    });
  }

  entries.sort((a, b) => b.prefix.length - a.prefix.length);
  return entries;
}

function isRelativeSpecifier(specifier: string): boolean {
  return (
    specifier.startsWith('./') ||
    specifier.startsWith('../') ||
    specifier === '.' ||
    specifier === '..'
  );
}

function findFirstMatchingTarget(
  targets: readonly string[],
  projectFiles: ReadonlySet<string>
): string | undefined {
  for (const target of targets) {
    const candidate = tryExtensions(target, projectFiles);
    if (candidate) return candidate;
  }
  return undefined;
}

function resolveViaAliases(
  specifier: string,
  ctx: ResolutionContext
): string | undefined {
  for (const alias of ctx.aliases) {
    const candidate = findFirstMatchingTarget(
      applyAlias(specifier, alias),
      ctx.projectFiles
    );
    if (candidate) return candidate;
  }
  return undefined;
}

export function resolveSpecifier(
  specifier: string,
  fromFile: string,
  ctx: ResolutionContext
): string | undefined {
  if (isRelativeSpecifier(specifier)) {
    const base = path.resolve(path.dirname(fromFile), specifier);
    return tryExtensions(base, ctx.projectFiles);
  }

  if (path.isAbsolute(specifier)) {
    return tryExtensions(specifier, ctx.projectFiles);
  }

  const aliasMatch = resolveViaAliases(specifier, ctx);
  if (aliasMatch) return aliasMatch;

  if (!ctx.baseUrl) return undefined;
  return tryExtensions(path.resolve(ctx.baseUrl, specifier), ctx.projectFiles);
}

function applyAlias(specifier: string, alias: AliasEntry): string[] {
  if (!alias.hasWildcard) {
    if (specifier !== alias.prefix) return [];
    return alias.targets.map((t) =>
      normalizeGraphPath(path.resolve(alias.baseDir, t.raw))
    );
  }

  if (!specifier.startsWith(alias.prefix)) return [];
  if (alias.suffix && !specifier.endsWith(alias.suffix)) return [];
  if (specifier.length < alias.prefix.length + alias.suffix.length) return [];

  const captured = specifier.slice(
    alias.prefix.length,
    specifier.length - alias.suffix.length
  );

  return alias.targets.map((t) => {
    const filled = t.hasWildcard
      ? t.prefix + captured + t.suffix
      : t.prefix;
    return normalizeGraphPath(path.resolve(alias.baseDir, filled));
  });
}

function tryExtensions(
  basePath: string,
  projectFiles: ReadonlySet<string>
): string | undefined {
  const normalized = normalizeGraphPath(basePath);

  if (projectFiles.has(normalized)) return normalized;

  for (const ext of EXTENSIONS) {
    const withExt = normalized + ext;
    if (projectFiles.has(withExt)) return withExt;
  }

  if (normalized.endsWith('.js')) {
    const tsVariant = normalized.slice(0, -3) + '.ts';
    if (projectFiles.has(tsVariant)) return tsVariant;
    const tsxVariant = normalized.slice(0, -3) + '.tsx';
    if (projectFiles.has(tsxVariant)) return tsxVariant;
  }

  for (const ext of EXTENSIONS) {
    const indexPath = normalizeGraphPath(path.join(normalized, 'index' + ext));
    if (projectFiles.has(indexPath)) return indexPath;
  }

  return undefined;
}
