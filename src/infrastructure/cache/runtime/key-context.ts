import { createRequire } from 'node:module';
import {
  PACKAGE_VERSION,
  CACHE_VERSION,
  stableSerialize,
} from '../../../core/index.js';
import { computeHash } from '../hashing.js';
import type { CacheKeyContext, CacheKeyContextOptions } from '../../../core/index.js';

const resolveParserVersion = (): string => {
  try {
    const require = createRequire(import.meta.url);
    const pkg = require('oxc-parser/package.json') as { version?: string };
    return String(pkg.version ?? 'unknown');
  } catch {
    return 'unknown';
  }
};

export const buildCacheKeyContext = (
  ruleNames: ReadonlyArray<string>,
  options: CacheKeyContextOptions = {}
): CacheKeyContext => {
  const sortedNames = [...ruleNames].sort();
  const ruleRegistryHash = computeHash(stableSerialize(sortedNames));

  return Object.freeze<CacheKeyContext>({
    toolVersion: PACKAGE_VERSION,
    schemaVersion: CACHE_VERSION,
    ruleRegistryHash,
    parserVersion: options.parserVersion ?? resolveParserVersion(),
    platform: process.platform,
    ...(options.frameworkAdapterId !== undefined
      ? { frameworkAdapterId: options.frameworkAdapterId }
      : {}),
    ...(options.frameworkAdapterVersion !== undefined
      ? { frameworkAdapterVersion: options.frameworkAdapterVersion }
      : {}),
    ...(options.projectId !== undefined
      ? { projectId: options.projectId }
      : {}),
    ...(options.projectConfigHash !== undefined
      ? { projectConfigHash: options.projectConfigHash }
      : {}),
  });
};

export const serializeCacheKeyContext = (ctx: CacheKeyContext): string => {
  const base = [
    ctx.toolVersion,
    ctx.schemaVersion,
    ctx.parserVersion,
    ctx.ruleRegistryHash,
    ctx.platform,
  ];
  if (ctx.frameworkAdapterId !== undefined) {
    base.push(`adapter:${ctx.frameworkAdapterId}`);
  }
  if (ctx.frameworkAdapterVersion !== undefined) {
    base.push(`adapterVersion:${ctx.frameworkAdapterVersion}`);
  }
  if (ctx.projectId !== undefined) {
    base.push(`project:${ctx.projectId}`);
  }
  if (ctx.projectConfigHash !== undefined) {
    base.push(`config:${ctx.projectConfigHash}`);
  }
  return base.join('::');
};
