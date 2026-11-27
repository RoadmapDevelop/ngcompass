/**
 * @fileoverview Concrete infrastructure adapters public module entry point.
 */
export type {
  AstCache,
  CacheConfig,
  CacheContext,
  CacheKeyContext,
  ConfigCache,
  DriverConfig,
  FileCache,
  FileCacheEntry,
  FileMeta,
  MetaCache,
  PlanCache,
  ResultCache,
  SourceCache,
} from '../core/index.js';
export * from './cache/constants.js';
export { computeHash, initHasher } from './cache/hashing.js';
export * from './cache/runtime/key-context.js';
export * from './cache/runtime/context.js';
export * from './cache/runtime/runtime-cache.js';
export {
  adaptAsyncDriverToCachePort,
  createDiskCachePortAdapter,
  createMemoryCachePortAdapter,
} from './cache/cache-port-adapters.js';
export {
  createNodeFileSystemPort,
  defaultNodeFileSystemPort,
} from './fs/node-filesystem-port.js';
export {
  createNodeGitPort,
  defaultNodeGitPort,
} from './git/node-git-port.js';
export { createNodeWorkerPort } from './workers/node-worker-port.js';
export { createXxHashPort, defaultXxHashPort } from './hashing/xxhash-port.js';
