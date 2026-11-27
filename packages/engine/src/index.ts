export type {
  AnalysisContext,
  AnalysisFileProgress,
  AnalysisOptions,
  BatchRuleExecutorFn,
  CallGraphEdge,
  CallGraphNode,
  ExecutionContext,
  ExternalCall,
  FileCallGraph,
  FileComplexity,
  FileUnitInput,
  FunctionComplexity,
  FunctionKind,
  ImportGraphResult,
  OxcGraphOptions,
  PerformanceReport,
  ProjectComplexityOptions,
  RuleCheckerFn,
  RuleHandler,
  SpecInput,
  StreamType,
  StyleInput,
  TemplateInput,
  TypeAwareAnalysisContext,
  TypeAwareAnalysisContextOptions,
  VisitorEntry,
  VisitorMap,
} from './models/index.js';

export * from './execution/rule-handler.js';

export * from './execution/visitor-registry.js';

export * from './execution/single-pass-engine.js';

export {
  buildArtifactsFromRuleContext,
  buildTemplateArtifacts,
} from './execution/context-artifacts.js';

export {
  executeDefinitionsOnArtifacts,
  runSinglePassDefinitions,
  type RunSinglePassDefinitionsOptions,
  type SinglePassDefinitionsOutput,
} from './execution/definition-executor.js';

export {
  createRuleExecutionAdapter,
  type RuleDefinitionLookup,
  type RuleExecutionAdapter,
} from './execution/rule-execution-adapter.js';

export * from './context/rule-context-factory.js';

export {
  createDefaultStrategyRegistry,
  createExecutionStrategyRegistry,
  createInProcessSyntaxStrategy,
  createProjectAnalysisStrategy,
  createTypeAwareProcessStrategy,
  createWorkerSyntaxStrategy,
  InProcessSyntaxStrategy,
  partitionTasksIntoSlices,
  ProjectAnalysisStrategy,
  TypeAwareProcessStrategy,
  WorkerSyntaxStrategy,
  type ExecutionCapabilityClass,
  type ExecutionPlanSlice,
  type ExecutionStrategy,
  type ExecutionStrategyContext,
  type ExecutionStrategyRegistry,
  type ExecutionStrategyResult,
  type ProjectAnalysisStrategyOptions,
  type TypeAwareProcessStrategyOptions,
  type WorkerSyntaxStrategyOptions,
} from './strategies/index.js';

export {
  classifyExecutionError,
  computeAdaptiveFileBudget,
  createFailureIsolationPolicy,
  createMemoryPolicy,
  createProgressPublisher,
  createRetryPolicy,
  createTimeoutPolicy,
  createWatchdog,
  decideChunkRecovery,
  DEFAULT_PARENT_GC_PRESSURE_RATIO,
  DEFAULT_TYPE_AWARE_CHILD_TIMEOUT_MS,
  evaluatePreflightHeapAdvisory,
  executeWithRetry,
  resolveChildExecArgv,
  withTimeout,
  type AnalysisProgressEvent,
  type ChunkRecoveryContext,
  type ChunkRecoveryDecision,
  type ExecutionErrorCategory,
  type FailureIsolationPolicy,
  type FailureIsolationPolicyOptions,
  type MemoryPolicy,
  type MemoryPolicyOptions,
  type ProgressEventListener,
  type ProgressPublisher,
  type ProgressPublisherOptions,
  type QuarantineReportInput,
  type RetryExecutionOptions,
  type RetryPolicy,
  type TimeoutPolicy,
  type TimeoutPolicyOptions,
  type Watchdog,
} from './policies/index.js';

export {
  createDiagnosticAggregator,
  isRuleResult,
  isValidAnalysisResult,
  persistGlobalAnalysisCache,
  retrieveSkippedResults,
  type AggregatedAnalysisOutput,
  type DiagnosticAggregationInput,
  type DiagnosticAggregator,
  type StageTiming,
} from './aggregation/index.js';

export {
  createAnalysisCoordinator,
  runAnalysis,
  type AnalysisCoordinator,
  type AnalysisCoordinatorOptions,
} from './coordinator/index.js';

export {
  buildFileProgress,
  isAnalysisFileProgress,
  isWorkerFileProgress,
} from './analysis/progress.js';

export { createAnalysisContext } from './analysis/analysis-context.js';

export {
  createAnalysisSession,
  type AnalysisSession,
  type AnalysisSessionOptions,
} from './analysis/analysis-session.js';

export {
  buildProjectContext,
  buildImportGraphOnly,
} from './context/project-context-builder.js';

export { createTypeAwareAnalysisContext } from './context/type-aware-context.js';


export { createAngularTypeIndex } from './context/angular-type-index.js';

export { executeBatchedTasks } from './execution/runner.js';

export {
  NOOP_RULE_EXECUTOR,
  createRuleExecutor,
  type RuleExecutor,
} from './execution/rule-executor.js';

export * from './analysis/analysis-stats.js';

export * from './constants.js';

export {
  requestGarbageCollection,
  requestGarbageCollectionUnderPressure,
  getHeapPressureRatio,
} from './analysis/runtime-memory.js';

export * from './execution/worker-pool.js';

export * from './project-graph/cycle-detector.js';

export * from './project-graph/graph-scope.js';

export { buildImportGraphOxc } from './project-graph/import-graph-oxc.js';

export { computeFileComplexity } from './complexity/complexity-analyzer.js';

export { computeProjectComplexity } from './complexity/compute-project-complexity.js';

export { computeFileCallGraph } from './callgraph/call-graph-analyzer.js';

export { analyzeFileCallGraph } from './callgraph/compute-file-call-graph.js';

export { computeFileUnit } from './visualize/compute-file-unit.js';

export { analyzeFileUnitGraph } from './visualize/file-unit-analyzer.js';



export {
  ARTIFACT_CACHE_SCHEMA_VERSION,
  buildVersionedArtifactCacheKey,
  createAnalysisArtifactStore,
  createCachedArtifactStore,
  createArtifactDependencyTracker,
  createArtifactMetricsCollector,
  formatArtifactMetricsSummary,
  buildArtifactKey,
  normalizeArtifactSubject,
  deriveArtifactContentHash,
  type ArtifactCacheCodec,
  type ArtifactCacheKeyInputs,
  type CreateAnalysisArtifactStoreOptions,
  type CreateCachedArtifactStoreOptions,
  type PersistedArtifactEnvelope,
  type ArtifactDependencyTracker,
  type ArtifactMetricsCollector,
  type NormalizedArtifactSubject,
} from './artifacts/index.js';
export {
  createArtifactMaterializer,
  type ArtifactMaterializer,
} from './analysis/artifact-materializer.js';

export {
  runKernelAnalysis,
  type KernelAnalysisOutput,
  type KernelAnalysisRequest,
} from './analysis/kernel-runner.js';

export {
  ANGULAR_CAPABILITIES,
  ANGULAR_COMPONENT_GRAPH_CAPABILITY,
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  angularAdapter,
  createAngularAdapter,
  createAngularSemanticProviders,
  createAngularTemplateAstProvider,
  detectAngularWorkspace,
  loadAngularProject,
  type AngularComponentGraphArtifact,
  type AngularProject,
  type AngularProjectArtifact,
  type AngularTemplateAstArtifact,
  type AngularTypeCheckerArtifact,
} from './frameworks/angular/index.js';

export type {
  BoxKind,
  EdgeDirection,
  EdgeKind,
  FileUnitGraph,
  LaneKind,
  LaneStatus,
  UnitBox,
  UnitEdge,
  UnitLane,
  VisualizeError,
  VisualizeErrorKind,
} from './visualize/unit-graph.js';
