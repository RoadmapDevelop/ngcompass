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
