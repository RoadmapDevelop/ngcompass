import process from 'node:process';
import type {
  AnalysisResult,
  CacheContext,
  NormalizedAnalyzerConfig,
  ResolvedRulesMap,
  RuleResult,
} from '../../../core/index.js';
import {
  buildExecutionPlan,
  createRuleExecutionAdapter,
  createRuleExecutor,
  runAnalysis,
  type AnalysisFileProgress,
  type ExecutionPlanOutput,
} from '../../../analysis/index.js';
import {
  buildAngularArtifactsFromRuleContext,
  createTypeAwareAnalysisContext,
} from '../../../frameworks/angular/index.js';
import {
  defaultNodeFileSystemPort,
  initHasher,
} from '../../../infrastructure/index.js';
import type { Reporter } from '../../../reporters/index.js';
import {
  createBuiltinRuleRegistry,
  type RuleRegistry,
} from '../../../rules/index.js';
import type { NgCompassWorkerPaths } from '../../composition/create-ngcompass.js';
import type {
  AnalyzeOptions,
  EffectivePerformanceOptions,
} from '../models/index.js';

export {
  discoverFilesStep,
  loadConfigurationStep,
  resolveRulesStep,
  type DiscoverFilesStepInput,
  type LoadConfigurationStepInput,
  type ResolveRulesStepInput,
} from './discovery-steps.js';

export interface BuildPlanStepInput {
  readonly files: ReadonlyArray<string>;
  readonly rules: ResolvedRulesMap;
  readonly cache: CacheContext | undefined;
  readonly options: AnalyzeOptions;
  readonly reporter: Reporter;
  readonly config: NormalizedAnalyzerConfig;
  readonly maxWorkers: number;
}

export interface RunAnalysisStepInput {
  readonly plan: ExecutionPlanOutput;
  readonly cache: CacheContext | undefined;
  readonly performanceOptions: EffectivePerformanceOptions;
  readonly options: AnalyzeOptions;
  readonly reporter: Reporter;
  readonly files: ReadonlyArray<string> | undefined;
  readonly config: NormalizedAnalyzerConfig | undefined;
  readonly onProgress: (completed: number, total: number) => void;
  readonly onFileProgress: (event: AnalysisFileProgress) => void;
  readonly onNotice: (message: string) => void;
  readonly onFileSkipped: (filePath: string) => void;
  readonly workerPaths?: NgCompassWorkerPaths;
  readonly registry?: RuleRegistry;
}

export interface SaveToCacheStepInput {
  readonly results: readonly RuleResult[];
  readonly cache: CacheContext | undefined;
  readonly options: AnalyzeOptions;
  readonly reporter: Reporter;
}

function reportPlanOutcome(
  plan: ExecutionPlanOutput,
  elapsedMs: number,
  reporter: Reporter
): void {
  if (plan.precomputedAnalysis) {
    reporter.info('❯ Reused cached analysis plan');
  } else {
    reporter.info(
      `❯ Prepared ${plan.tasks.length.toLocaleString()} checks in ${elapsedMs.toFixed(0)}ms`
    );
  }
  reporter.debug(`Plan build: ${elapsedMs.toFixed(2)}ms`);
}

export async function buildPlanStep(
  input: BuildPlanStepInput
): Promise<ExecutionPlanOutput | null> {
  const tStart = performance.now();
  input.reporter.step('❯ Planning analysis...');
  await initHasher();

  const planResult = await buildExecutionPlan({
    files: input.files,
    rules: input.rules,
    rootDir: process.cwd(),
    cache: input.cache,
    debug: input.options.debug,
    incremental: input.options.force ? { forceRerun: true } : undefined,
    workerCount: input.maxWorkers,
    overrides: input.config.overrides,
    fs: defaultNodeFileSystemPort,
  });

  if (!planResult.ok) {
    input.reporter.error(
      new Error(`Execution plan building failed: ${planResult.error.message}`)
    );
    return null;
  }

  reportPlanOutcome(planResult.data, performance.now() - tStart, input.reporter);
  return planResult.data;
}

function createAnalysisRuleExecutor(
  registry?: RuleRegistry
): ReturnType<typeof createRuleExecutor> {
  const activeRegistry =
    registry && registry.size > 0 ? registry : createBuiltinRuleRegistry();
  const adapter = createRuleExecutionAdapter(activeRegistry);
  return createRuleExecutor(
    adapter.executeBatchedRules,
    adapter.isRegisteredRule
  );
}

function buildRunAnalysisOptions(
  input: RunAnalysisStepInput,
  ruleExecutor: ReturnType<typeof createRuleExecutor>
): Parameters<typeof runAnalysis>[1] {
  return {
    rootDir: process.cwd(),
    cache: input.cache,
    debug: input.options.debug,
    files: input.files,
    maxWorkers: input.performanceOptions.maxWorkers,
    skipTypeCheck: input.options.skipTypeCheck,
    parserOptions: input.config?.parserOptions,
    executionWorkerPath: input.workerPaths?.executionWorkerPath,
    typeAwareWorkerPath: input.workerPaths?.typeAwareWorkerPath,
    ruleExecutor,
    fileSystem: defaultNodeFileSystemPort,
    createTypeAwareContext: (rootDir, rootFiles, parserOptions, ctxOptions) =>
      createTypeAwareAnalysisContext(rootDir, rootFiles, {
        ...ctxOptions,
        parserOptions,
        fs: defaultNodeFileSystemPort,
      }),
    buildFrameworkArtifacts: buildAngularArtifactsFromRuleContext,
    onProgress: input.onProgress,
    onFileProgress: input.onFileProgress,
    onNotice: input.onNotice,
    onFileSkipped: input.onFileSkipped,
  };
}

export async function runAnalysisStep(
  input: RunAnalysisStepInput
): Promise<AnalysisResult | null> {
  const tStart = performance.now();
  const ruleExecutor = createAnalysisRuleExecutor(input.registry);
  const result = await runAnalysis(
    input.plan,
    buildRunAnalysisOptions(input, ruleExecutor)
  );

  if (!result.ok) {
    input.reporter.error(new Error(`Analysis failed: ${result.error.message}`));
    return null;
  }

  input.reporter.debug(
    `Execution: ${(performance.now() - tStart).toFixed(2)}ms`
  );
  return result.data;
}

export async function saveToCacheStep(
  input: SaveToCacheStepInput
): Promise<void> {
  if (!input.cache) return;
  const tStart = performance.now();
  const cacheEntries: [string, RuleResult][] = [];

  for (const result of input.results) {
    if (result.taskId) {
      cacheEntries.push([result.taskId, result]);
    }
  }

  if (cacheEntries.length === 0) return;

  await input.cache.results.setMany(cacheEntries);
  if (input.options.debug) {
    input.reporter.debug(
      `Saved ${cacheEntries.length} results to cache (${(performance.now() - tStart).toFixed(2)}ms)`
    );
  }
}
