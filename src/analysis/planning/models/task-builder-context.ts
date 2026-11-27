import type { FileSystemPort } from '../../../core/index.js';
import type { CacheKeyContext } from '../../../core/index.js';
import type { ComponentGraphLookup } from './component-node.js';
import type { TaskInputs } from './task.js';

export interface GraphStats {
  hits: number;
  misses: number;
  fallbacks: number;
}

export interface TaskBuilderContext {
  hashCache?: Map<string, string>;
  resourceCache?: Map<string, TaskInputs>;
  directoryCache?: Map<string, string[]>;
  globalHash?: string;
  componentGraph?: ComponentGraphLookup;
  graphStats?: GraphStats;

  cacheKeyCtx?: CacheKeyContext;
  fs?: FileSystemPort;
}
