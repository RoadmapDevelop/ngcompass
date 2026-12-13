import { debug, timeEnd } from '../../../core/index.js';
import type {
  ExpandedPatterns,
  NormalizedOptions,
  ScanOptions,
  ScanStatistics,
} from '../models/index.js';

export const logScanStart = (options: ScanOptions): void => {
  debug('scanner', `Starting file discovery in: ${options.rootDir}`);
  debug('scanner', `Include patterns: ${options.include.join(', ')}`);
  debug('scanner', `Exclude patterns: ${options.exclude.join(', ')}`);
};

export const logNormalization = (
  normalized: NormalizedOptions,
  patterns: ExpandedPatterns
): void => {
  debug('scanner', `Normalized rootDir: ${normalized.rootDir}`);
  debug(
    'scanner',
    `Expanded to ${patterns.include.length} include patterns, ${patterns.ignore.length} ignore patterns`
  );
};

export const logFiltering = (
  fileCount: number,
  filteredCount: number
): void => {
  debug(
    'scanner',
    `After filters: ${fileCount} files (${filteredCount} filtered out)`
  );
};

export const logScanEnd = (stats: ScanStatistics, scanTime: number): void => {
  debug(
    'scanner',
    `Scan complete: ${stats.totalFiles} files in ${scanTime.toFixed(1)}ms`
  );

  const breakdown = Array.from(stats.byExtension.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([ext, count]) => `${ext}:${count}`)
    .join(', ');
  debug('scanner', `Breakdown: ${breakdown}`);

  if (stats.totalFiles === 0) {
    debug(
      'scanner',
      'No files found matching patterns. Check your include/exclude configuration.'
    );
  }
};

export const logAndReturnError = (phase: string, error: Error): void => {
  const scanTime = timeEnd('file-scan');
  debug(
    'scanner',
    `${phase} failed after ${scanTime.toFixed(1)}ms: ${error.message}`
  );
};
