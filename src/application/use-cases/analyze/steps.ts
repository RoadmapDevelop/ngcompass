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
} from './discovery-steps.js';

export async function buildPlanStep(
  files: ReadonlyArray<string>,
  rules: ResolvedRulesMap,
  cache: CacheContext | undefined,
  options: AnalyzeOptions,
  reporter: Reporter,
  config: NormalizedAnalyzerConfig,
  maxWorkers: number
): Promise<ExecutionPlanOutput | null> {
  const tStart = performance.now();
  reporter.step('❯ Planning analysis...');
  await initHasher();

  const planResult = await buildExecutionPlan({
    files,
    rules,
    rootDir: process.cwd(),
    cache,
    debug: options.debug,
    incremental: options.force ? { forceRerun: true } : undefined,
    workerCount: maxWorkers,
    overrides: config.overrides,
    fs: defaultNodeFileSystemPort,
  });

  if (!planResult.ok) {
    reporter.error(
      new Error(`Execution plan building failed: ${planResult.error.message}`)
    );
    return null;
  }

  if (planResult.data.precomputedAnalysis) {
    reporter.info('❯ Reused cached analysis plan');
  } else {
    reporter.info(
      `❯ Prepared ${planResult.data.tasks.length.toLocaleString()} checks in ${(performance.now() - tStart).toFixed(0)}ms`
    );
  }

  reporter.debug(`Plan build: ${(performance.now() - tStart).toFixed(2)}ms`);
  return planResult.data;
}

export async function runAnalysisStep(
  plan: ExecutionPlanOutput,
  cache: CacheContext | undefined,
  performanceOptions: EffectivePerformanceOptions,
  options: AnalyzeOptions,
  reporter: Reporter,
  files: ReadonlyArray<string> | undefined,
  config: NormalizedAnalyzerConfig | undefined,
  onProgress: (completed: number, total: number) => void,
  onFileProgress: (event: AnalysisFileProgress) => void,
  onNotice: (message: string) => void,
  onFileSkipped: (filePath: string) => void,
  workerPaths?: NgCompassWorkerPaths,
  registry?: RuleRegistry
): Promise<AnalysisResult | null> {
  const tStart = performance.now();
  const activeRegistry =
    registry && registry.size > 0 ? registry : createBuiltinRuleRegistry();
  const adapter = createRuleExecutionAdapter(activeRegistry);
  const ruleExecutor = createRuleExecutor(
    adapter.executeBatchedRules,
    adapter.isRegisteredRule
  );

  const result = await runAnalysis(plan, {
    rootDir: process.cwd(),
    cache,
    debug: options.debug,
    files,
    maxWorkers: performanceOptions.maxWorkers,
    skipTypeCheck: options.skipTypeCheck,
    parserOptions: config?.parserOptions,
    executionWorkerPath: workerPaths?.executionWorkerPath,
    typeAwareWorkerPath: workerPaths?.typeAwareWorkerPath,
    ruleExecutor,
    fileSystem: defaultNodeFileSystemPort,
    createTypeAwareContext: (rootDir, rootFiles, parserOptions, ctxOptions) =>
      createTypeAwareAnalysisContext(
        rootDir,
        rootFiles,
        parserOptions,
        ctxOptions,
        defaultNodeFileSystemPort
      ),
    buildFrameworkArtifacts: buildAngularArtifactsFromRuleContext,
    onProgress,
    onFileProgress,
    onNotice,
    onFileSkipped,
  });

  if (!result.ok) {
    reporter.error(new Error(`Analysis failed: ${result.error.message}`));
    return null;
  }

  reporter.debug(`Execution: ${(performance.now() - tStart).toFixed(2)}ms`);
  return result.data;
}

export async function saveToCacheStep(
  results: readonly RuleResult[],
  cache: CacheContext | undefined,
  options: AnalyzeOptions,
  reporter: Reporter
): Promise<void> {
  if (!cache) {
    return;
  }
  const tStart = performance.now();
  const cacheEntries: [string, RuleResult][] = [];

  for (const result of results) {
    if (result.taskId) {
      cacheEntries.push([result.taskId, result]);
    }
  }

  if (cacheEntries.length > 0) {
    await cache.results.setMany(cacheEntries);
    if (options.debug) {
      reporter.debug(
        `Saved ${cacheEntries.length} results to cache (${(performance.now() - tStart).toFixed(2)}ms)`
      );
    }
  }
}
