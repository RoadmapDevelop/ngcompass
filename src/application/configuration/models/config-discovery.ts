import type { CacheContext } from '../../../core/index.js';

export interface ConfigDiscoveryResult {
  config: unknown;
  filepath: string;
  content: string;
  contentHash: string;
  isEmpty?: boolean;
}

export interface ValidateConfigOptions {
  cwd: string;

  profile?: string;

  cache?: CacheContext;
}
