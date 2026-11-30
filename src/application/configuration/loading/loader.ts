import {
  type CacheContext,
  CACHE_VERSION,
  PACKAGE_VERSION,
  debug,
  time,
  timeEnd,
  type ConfigValidationResult,
} from '../../../core/index.js';

import * as path from 'node:path';

import { detectAngularVersion } from '../angular/detect-version.js';
import { createDefaultContext } from '../health/context.js';
import { validateConfiguration } from '../health/validator.js';
import type {
  AngularVersionDetection,
  ConfigDiscoveryResult,
  ValidateConfigOptions,
} from '../models/index.js';
import { findAndLoadConfig } from './discovery.js';

interface CacheLookupInput {
  readonly loaded: ConfigDiscoveryResult | null;
  readonly profile: string | undefined;
  readonly detection: AngularVersionDetection;
  readonly cache?: CacheContext;
}

export async function resolveConfig(
  options: ValidateConfigOptions
): Promise<ConfigValidationResult> {
  time('config-resolution');
  const { cwd, profile, cache } = options;
  debug(
    'loader',
    `Starting config resolution (cwd: ${cwd}, profile: ${profile || 'none'})`
  );

  const loaded = await findAndLoadConfig(cwd);
  const detection = detectWorkspaceAngularVersion(loaded, cwd);
  const { hash, cachedResult } = await tryLoadFromCache({
    loaded,
    profile,
    detection,
    cache,
  });

  if (cachedResult) {
    const resolutionTime = timeEnd('config-resolution');
    debug(
      'loader',
      `Cache HIT - returning cached result (${resolutionTime.toFixed(1)}ms)`
    );
    return cachedResult;
  }

  debug('loader', 'Cache MISS - running validation');
  const validated = await runValidation(loaded, profile, cache);
  const result = applyDetectedAngularVersion(validated, detection.version);
  await persistValidationCache(cache, hash, result);

  const resolutionTime = timeEnd('config-resolution');
  debug('loader', `Config resolution complete: ${resolutionTime.toFixed(1)}ms`);
  return result;
}

function detectWorkspaceAngularVersion(
  loaded: ConfigDiscoveryResult | null,
  cwd: string
): AngularVersionDetection {
  const detection = detectAngularVersion(
    resolveAnchorDir(loaded, cwd),
    readConfiguredAngularVersion(loaded)
  );
  const reasonSuffix = detection.reason ? ` - ${detection.reason}` : '';
  debug(
    'loader',
    `Angular version: ${detection.version ?? 'unknown'} (source: ${detection.source})${reasonSuffix}`
  );
  return detection;
}

async function persistValidationCache(
  cache: CacheContext | undefined,
  hash: string | undefined,
  result: ConfigValidationResult
): Promise<void> {
  const status = result.report.valid
    ? 'valid'
    : `invalid (${result.report.issues.length} issues)`;
  debug('loader', `Validation complete: ${status}`);

  if (cache && hash) {
    await cache.configs.set(hash, result);
    debug('loader', `Cached validation result: key=${hash.substring(0, 8)}...`);
  }
}

function resolveAnchorDir(
  loaded: ConfigDiscoveryResult | null,
  cwd: string
): string {
  return loaded?.filepath ? path.dirname(loaded.filepath) : cwd;
}

function readConfiguredAngularVersion(
  loaded: ConfigDiscoveryResult | null
): string | undefined {
  const raw = loaded?.config;
  if (typeof raw !== 'object' || raw === null) return undefined;

  const value = (raw as Record<string, unknown>).angularVersion;
  return typeof value === 'string' ? value : undefined;
}

function applyDetectedAngularVersion(
  result: ConfigValidationResult,
  version: string | null
): ConfigValidationResult {
  if (!result.config) return result;
  return { ...result, config: { ...result.config, angularVersion: version } };
}

async function tryLoadFromCache(
  input: CacheLookupInput
): Promise<{ hash?: string; cachedResult?: ConfigValidationResult }> {
  if (!input.cache) return {};

  const hashInput = [
    input.loaded?.contentHash ?? '',
    input.profile ?? '',
    PACKAGE_VERSION,
    CACHE_VERSION,
    input.detection.version ?? 'unknown',
  ].join('::');

  const hash = input.cache.computeHash(hashInput);
  debug('loader', `Cache lookup: key=${hash.substring(0, 8)}...`);

  const cachedResult = await input.cache.configs.get(hash);
  return { hash, cachedResult };
}

async function runValidation(
  loaded: ConfigDiscoveryResult | null,
  profile: string | undefined,
  cache?: CacheContext
): Promise<ConfigValidationResult> {
  const rawConfig = (loaded?.config ?? {}) as Record<string, unknown>;
  const context = createDefaultContext({ profile });

  return validateConfiguration(rawConfig, context, {
    filePath: loaded?.filepath,
    fileContent: loaded?.content,
    astCache: cache?.asts,
    contentHash: loaded?.contentHash,
  });
}
