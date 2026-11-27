import type { CacheInfo } from '@ngcompass/common';
import type {
  AstCache,
  ConfigCache,
  FileCache,
  MetaCache,
  PlanCache,
  ResultCache,
  SourceCache,
} from './cache-service.js';

export type { CacheInfo };

export interface CacheContext {
  sources: SourceCache;
  asts: AstCache;
  results: ResultCache;
  configs: ConfigCache;
  metas: MetaCache;
  plans: PlanCache;
  files: FileCache;

  analysis: ResultCache;

  computeHash: (content: string, salt?: string) => string;

  prune: () => Promise<void>;

  clear: () => Promise<void>;

  clearType: (type: 'ast' | 'config' | 'results' | 'all') => Promise<void>;

  getInfo: () => Promise<CacheInfo>;

  getCachePath: () => string;

  flush: () => Promise<void>;
}

export interface CreateRuntimeCacheOptions {
  allowDisabled?: boolean;
}
