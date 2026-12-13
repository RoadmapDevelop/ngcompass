export type * from './models/file-filter.js';
export type * from './models/scan-progress.js';
export type {
  ExpandedPatterns,
  NormalizedOptions,
  ScanOptions,
} from './models/scan-options.js';
export type { ScanResult, ScanStatistics } from './models/scan-result.js';

export { Err, Ok } from '../../core/index.js';
export type { Result } from '../../core/index.js';

export { scan } from './discovery/scan.js';
export { normalizeOptions, validateOptions } from './normalize.js';
export {
  expandPatterns,
  isValidPattern,
  normalizePattern,
  validatePatterns,
} from './discovery/patterns.js';
export {
  deduplicateFiles,
  filterByExtension,
  filterByPattern,
} from './filters.js';
export { calculateStats, type CalculateStatsOptions } from './stats.js';
export {
  createGitignoreFilter,
  createPassThroughFilter,
  loadAllGitignoreFilters,
} from './discovery/gitignore.js';
