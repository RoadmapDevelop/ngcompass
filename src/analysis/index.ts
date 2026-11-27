/**
 * @fileoverview Framework-neutral analysis kernel module entry point (ARC-32 scaffold).
 */
export * from '@ngcompass/engine';
export * from '@ngcompass/planner';
export {
  calculateStats as calculateScanStats,
  createGitignoreFilter,
  createPassThroughFilter,
  deduplicateFiles,
  expandPatterns,
  filterByExtension,
  filterByPattern,
  isValidPattern,
  loadAllGitignoreFilters,
  normalizeOptions,
  normalizePattern,
  scan,
  validateOptions,
  validatePatterns,
  type ExpandedPatterns,
  type NormalizedOptions,
  type OnProgressCallback,
  type ScanOptions,
  type ScanResult,
  type ScanStatistics,
} from '@ngcompass/scanner';
