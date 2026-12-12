/**
 * @fileoverview Application use cases, configuration, baseline & composition root entry point.
 */
export * from './baseline/index.js';
export * from './configuration/index.js';
import {
  createNgCompass as composeNgCompass,
  type CreateNgCompassOptions,
  type NgCompassApplication,
} from './composition/create-ngcompass.js';

export function createNgCompass(
  options: CreateNgCompassOptions = {}
): NgCompassApplication {
  return composeNgCompass(options);
}

export {
  type CreateNgCompassOptions,
  type NgCompassApplication,
  type NgCompassWorkerPaths,
  type ReporterFactory,
} from './composition/create-ngcompass.js';
export {
  buildImportGraphOxc,
  collectNeighborhood,
  computeFileUnit,
  computeProjectComplexity,
  filterCyclesByNeighborhood,
  findCircularDependencies,
  scopeGraphToNodes,
  type FileComplexity,
  type ImportGraphResult,
  type OxcGraphOptions,
  type ProjectComplexityOptions,
} from './use-cases/analysis-facades.js';
export * from './use-cases/analyze/baseline.js';
export * from './use-cases/analyze/options.js';
export * from './use-cases/analyze/progress.js';
export * from './use-cases/analyze/resolve.js';
export * from './use-cases/analyze/steps.js';
export * from './use-cases/baseline-use-case.js';
export * from './use-cases/circular-export.js';
export * from './use-cases/circular-report.js';
export * from './use-cases/complexity-report.js';
export * from './use-cases/exit.js';
export * from './use-cases/spinner.js';
export type * from './use-cases/models/index.js';
export {
  builtinPresets,
  createBuiltinRuleRegistry,
  getBuiltinPreset,
  getRuleListEntries,
  isBuiltinPreset,
  RuleRegistry,
} from '../rules/index.js';
