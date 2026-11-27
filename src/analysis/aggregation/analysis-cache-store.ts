import { type AnalysisResult, debug } from '../../core/index.js';

import type { AnalysisOptions } from '../models/index.js';
import type { FailureIsolationPolicy } from '../policies/index.js';

const MAX_FULL_ANALYSIS_CACHE_RESULTS = 20_000;

/**
 * Persists a full analysis result under its global plan hash when caching is
 * enabled and result volume stays within the serialization safety limit.
 */
export async function persistGlobalAnalysisCache(
  globalHash: string | undefined,
  result: AnalysisResult,
  options: AnalysisOptions,
  isolation: FailureIsolationPolicy
): Promise<void> {
  if (!options.cache || !globalHash) return;

  if (result.results.length > MAX_FULL_ANALYSIS_CACHE_RESULTS) {
    debug(
      'engine',
      `Skipping full analysis cache: ${result.results.length} results exceeds ${MAX_FULL_ANALYSIS_CACHE_RESULTS} result safety limit`
    );
    return;
  }

  debug('engine', 'Caching full analysis result for global hash...');
  if (options.debug) {
    debug('engine', `Analysis Results: ${result.results.length} items`);
    if (result.results.length > 0) {
      debug(
        'engine',
        `Sample item keys: ${Object.keys(result.results[0]).join(', ')}`
      );
    }
  }

  try {
    await options.cache.analysis.set(globalHash, result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    debug('engine', `Failed to cache analysis result: ${msg}`);
    isolation.recordCacheWriteFailure(err);
  }
}
