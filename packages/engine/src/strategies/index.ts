export type {
  ExecutionCapabilityClass,
  ExecutionPlanSlice,
  ExecutionStrategy,
  ExecutionStrategyContext,
  ExecutionStrategyResult,
} from './contracts.js';

export {
  createExecutionStrategyRegistry,
  type ExecutionStrategyRegistry,
} from './registry.js';

export {
  createInProcessSyntaxStrategy,
  executeLocalFileBatches,
  InProcessSyntaxStrategy,
  type LocalBatchExecutionOptions,
} from './in-process-syntax-strategy.js';

export {
  createWorkerSyntaxStrategy,
  WorkerSyntaxStrategy,
  type WorkerSyntaxStrategyOptions,
} from './worker-syntax-strategy.js';

export {
  computeAdaptiveFileBudget,
  executeTypeAwareChunkInChildProcess,
  executeTypeAwareInProcess,
  resolveChildExecArgv,
  TypeAwareChildFailure,
  type TypeAwareChildChunkParams,
  type TypeAwareChildFactory,
  type TypeAwareChildFailureReason,
  type TypeAwareChildProcessLike,
} from './type-aware-child-runner.js';

export {
  createTypeAwareProcessStrategy,
  getTypeAwareFileConcurrency,
  getTypeScriptRootFiles,
  TypeAwareProcessStrategy,
  type TypeAwareChunkWork,
  type TypeAwareProcessStrategyOptions,
} from './type-aware-process-strategy.js';

export {
  createProjectAnalysisStrategy,
  ProjectAnalysisStrategy,
  type ProjectAnalysisStrategyOptions,
} from './project-analysis-strategy.js';

export { partitionTasksIntoSlices } from './slice-partitioner.js';

import { createInProcessSyntaxStrategy } from './in-process-syntax-strategy.js';
import { createProjectAnalysisStrategy } from './project-analysis-strategy.js';
import {
  createExecutionStrategyRegistry,
  type ExecutionStrategyRegistry,
} from './registry.js';
import { createTypeAwareProcessStrategy } from './type-aware-process-strategy.js';
import { createWorkerSyntaxStrategy } from './worker-syntax-strategy.js';

export function createDefaultStrategyRegistry(): ExecutionStrategyRegistry {
  return createExecutionStrategyRegistry([
    createWorkerSyntaxStrategy(),
    createInProcessSyntaxStrategy(),
    createTypeAwareProcessStrategy(),
    createProjectAnalysisStrategy(),
  ]);
}
