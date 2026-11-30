export {
  createDiagnosticAggregator,
  isRuleResult,
  isValidAnalysisResult,
  retrieveSkippedResults,
  type AggregatedAnalysisOutput,
  type DiagnosticAggregationInput,
  type DiagnosticAggregator,
  type StageTiming,
} from './diagnostic-aggregator.js';

export {
  persistGlobalAnalysisCache,
  type PersistGlobalAnalysisCacheInput,
} from './analysis-cache-store.js';
