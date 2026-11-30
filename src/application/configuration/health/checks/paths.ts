import * as fs from 'node:fs';
import type { ConfigIssue } from '../../../../core/index.js';
import { MESSAGES } from '../messages.js';
import type {
  ConfigBlockValidation,
  ValidationContext,
} from '../../models/index.js';
import type { ValidatedConfig } from '../../validation/schema.js';

const TRAVERSAL_TOKEN = '..';
const SENSITIVE_DIRS = ['/etc/', '\\etc\\', '/var/', '\\var\\'];
const PATH_SEPARATOR_RE = /[\\/]/;

function containsNodeModulesSegment(location: string): boolean {
  return location.split(PATH_SEPARATOR_RE).includes('node_modules');
}

function isUnderNodeModulesCache(location: string): boolean {
  const segments = location.split(PATH_SEPARATOR_RE);
  const idx = segments.indexOf('node_modules');
  return idx !== -1 && segments[idx + 1] === '.cache';
}

function resolveFromCwd(
  targetPath: string,
  context: ValidationContext
): string {
  return context.path.isAbsolute(targetPath)
    ? targetPath
    : context.path.resolve(context.cwd, targetPath);
}

export function validatePaths(
  config: ValidatedConfig,
  context: ValidationContext,
  basePath: (string | number)[] = []
): ConfigBlockValidation {
  const issues: ConfigIssue[] = [
    ...validateOutputPath(config.outputPath, context, basePath),
    ...validateCacheLocation(config.cache, context, basePath),
    ...validateParserOptions(config.parserOptions, context, basePath),
  ];

  return { issues };
}

function validateOutputPath(
  outputPath: string | undefined,
  context: ValidationContext,
  basePath: (string | number)[]
): ConfigIssue[] {
  if (!outputPath) return [];

  const issues: ConfigIssue[] = [];
  const path = [...basePath, 'outputPath'];

  if (outputPath.includes(TRAVERSAL_TOKEN)) {
    issues.push({ ...MESSAGES.OUTPUT_PATH_TRAVERSAL(outputPath), path });
  }
  if (SENSITIVE_DIRS.some((dir) => outputPath.includes(dir))) {
    issues.push({ ...MESSAGES.OUTPUT_PATH_SYSTEM_DIR(outputPath), path });
  }

  const dirIssue = checkOutputDirectoryAccess(outputPath, context, path);
  if (dirIssue) issues.push(dirIssue);
  return issues;
}

function checkOutputDirectoryAccess(
  outputPath: string,
  context: ValidationContext,
  path: (string | number)[]
): ConfigIssue | null {
  const dir = context.path.dirname(resolveFromCwd(outputPath, context));
  if (!context.fs.existsSync(dir)) {
    return { ...MESSAGES.OUTPUT_PATH_NOT_FOUND(dir), path };
  }

  try {
    context.fs.accessSync(dir, fs.constants.W_OK);
    return null;
  } catch {
    return { ...MESSAGES.OUTPUT_PATH_NOT_WRITABLE(dir), path };
  }
}

function validateCacheLocation(
  cache: ValidatedConfig['cache'],
  context: ValidationContext,
  basePath: (string | number)[]
): ConfigIssue[] {
  if (!cache || typeof cache !== 'object' || !cache.enabled || !cache.location) {
    return [];
  }

  const { location } = cache;
  const issues: ConfigIssue[] = [];
  const path = [...basePath, 'cache', 'location'];

  if (
    containsNodeModulesSegment(location) &&
    !isUnderNodeModulesCache(location)
  ) {
    issues.push({ ...MESSAGES.CACHE_IN_NODE_MODULES(location), path });
  }

  const cacheDir = context.path.dirname(resolveFromCwd(location, context));
  if (!context.fs.existsSync(cacheDir)) {
    issues.push({ ...MESSAGES.CACHE_PARENT_NOT_FOUND(cacheDir), path });
  }

  return issues;
}

function validateParserOptions(
  parserOptions: ValidatedConfig['parserOptions'],
  context: ValidationContext,
  basePath: (string | number)[]
): ConfigIssue[] {
  if (!parserOptions) return [];

  const issues: ConfigIssue[] = [];
  const { project, tsconfigRootDir } = parserOptions;

  if (project && !context.fs.existsSync(resolveFromCwd(project, context))) {
    issues.push({
      ...MESSAGES.TSCONFIG_PROJECT_NOT_FOUND(project),
      path: [...basePath, 'parserOptions', 'project'],
    });
  }

  if (
    tsconfigRootDir &&
    !context.fs.existsSync(resolveFromCwd(tsconfigRootDir, context))
  ) {
    issues.push({
      ...MESSAGES.TSCONFIG_ROOT_NOT_FOUND(tsconfigRootDir),
      path: [...basePath, 'parserOptions', 'tsconfigRootDir'],
    });
  }

  return issues;
}
