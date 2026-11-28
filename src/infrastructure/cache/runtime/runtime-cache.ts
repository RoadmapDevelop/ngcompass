import path from 'node:path';
import type {
  NormalizedAnalyzerConfig,
  CacheContext,
  CreateRuntimeCacheOptions,
} from '../../../core/index.js';
import { createCacheContext } from './context.js';

export const createRuntimeCache = (
  config: NormalizedAnalyzerConfig,
  cwd: string,
  options: CreateRuntimeCacheOptions = {}
): CacheContext | undefined => {
  if (!config.cache.enabled && !options.allowDisabled) {
    return undefined;
  }

  const useMemory = config.cache.strategy === 'memory';

  return createCacheContext({
    memory: useMemory ? { ttl: config.cache.ttl } : undefined,
    disk: useMemory
      ? undefined
      : {
          path: path.resolve(cwd, config.cache.location),
          ttl: config.cache.ttl,
        },
  });
};
