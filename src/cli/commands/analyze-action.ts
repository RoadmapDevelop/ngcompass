import process from 'node:process';
import pc from 'picocolors';
import { CacheContext, createRuntimeCache } from '../../infrastructure/index.js';
import {
  type Reporter,
  type ReporterFormat,
  type ResultSummary,
} from '../../reporters/index.js';
import {
  type NgCompassApplication,
  Spinner,
  exitWithError,
  resolvePerformanceOptions,
  type AnalyzeOptions,
  formatAnalysisProgressMessage,
  normalizeReporterFormat,
  resolveReporterFormat,
  shouldFailAnalysis,
  toError,
  buildPlanStep,
  discoverFilesStep,
  loadConfigurationStep,
  resolveRulesStep,
  runAnalysisStep,
  saveToCacheStep,
  createFileProgressLogger,
  applyBaselineStep,
} from '../../application/index.js';

type ResolvedConfig = NonNullable<
  Awaited<ReturnType<typeof loadConfigurationStep>>
>['config'];
type PerfOptions = ReturnType<typeof resolvePerformanceOptions>;
type EnabledRules = NonNullable<Awaited<ReturnType<typeof resolveRulesStep>>>;
type PlanResult = NonNullable<Awaited<ReturnType<typeof buildPlanStep>>>;
type AnalysisRunResult = NonNullable<Awaited<ReturnType<typeof runAnalysisStep>>>;
type BaselinedResult = NonNullable<Awaited<ReturnType<typeof applyBaselineStep>>>;

interface AnalyzeRunState {
  reporter: Reporter;
  activeCache: CacheContext | undefined;
  readonly startTime: number;
}

interface ConfiguredAnalyzeContext {
  readonly config: ResolvedConfig;
  readonly performanceOptions: PerfOptions;
  readonly reporterFormat: ReporterFormat;
  readonly reporter: Reporter;
  readonly activeCache: CacheContext | undefined;
}

interface PreparedAnalyzeSession extends ConfiguredAnalyzeContext {
  readonly files: readonly string[];
  readonly enabledRules: EnabledRules;
  readonly plan: PlanResult;
}

interface AnalysisExecutionOutput {
  readonly analysis: AnalysisRunResult;
  readonly skippedFiles: string[];
}

interface EmitAnalyzeReportInput {
  readonly session: PreparedAnalyzeSession;
  readonly execution: AnalysisExecutionOutput;
  readonly baselined: BaselinedResult;
  readonly startTime: number;
}

function buildReporterOptions(
  options: AnalyzeOptions,
  fallbackOutputPath?: string
): Parameters<NgCompassApplication['createReporter']>[1] {
  return {
    compact: !!options.compact,
    outputPath: options.output ?? fallbackOutputPath,
    quiet: !!options.quiet,
    noRecommendation: options.recommendation === false,
  };
}

async function loadAnalyzeContext(
  app: NgCompassApplication,
  options: AnalyzeOptions,
  state: AnalyzeRunState
): Promise<ConfiguredAnalyzeContext | undefined> {
  const configResult = await loadConfigurationStep({
    options,
    cache: app.cache,
    reporter: state.reporter,
    registry: app.ruleRegistry,
  });
  if (!configResult) return undefined;

  const { config } = configResult;
  const performanceOptions = resolvePerformanceOptions(options, config);
  const activeCache = createRuntimeCache(config, process.cwd());
  const reporterFormat = resolveReporterFormat(
    options.format,
    config.outputFormat
  );
  const reporter = app.createReporter(
    reporterFormat,
    buildReporterOptions(options, config.outputPath)
  );
  state.activeCache = activeCache;
  state.reporter = reporter;

  return { config, performanceOptions, reporterFormat, reporter, activeCache };
}

async function prepareAnalyzeSession(
  app: NgCompassApplication,
  options: AnalyzeOptions,
  state: AnalyzeRunState
): Promise<PreparedAnalyzeSession | undefined> {
  const context = await loadAnalyzeContext(app, options, state);
  if (!context) return undefined;

  const { config, performanceOptions, reporter, activeCache } = context;
  const files = await discoverFilesStep({ config, options, cache: activeCache, reporter });
  if (!files) return undefined;

  const enabledRules = await resolveRulesStep({
    config,
    options,
    reporter,
    registry: app.ruleRegistry,
  });
  if (!enabledRules) return undefined;

  const plan = await buildPlanStep({
    files,
    rules: enabledRules,
    cache: activeCache,
    options,
    reporter,
    config,
    maxWorkers: performanceOptions.maxWorkers,
  });
  return plan ? { ...context, files, enabledRules, plan } : undefined;
}

async function executeAnalysisWithProgress(
  app: NgCompassApplication,
  session: PreparedAnalyzeSession,
  options: AnalyzeOptions
): Promise<AnalysisExecutionOutput | undefined> {
  const { plan, activeCache, performanceOptions, reporter, files, config } = session;
  const progressStream =
    session.reporterFormat === 'console' ? process.stdout : process.stderr;
  const spinner = new Spinner(progressStream);
  const totalChecks = plan.tasks.length + (plan.skippedTasks?.length ?? 0);
  spinner.start(formatAnalysisProgressMessage(0, totalChecks));

  const skippedFiles: string[] = [];
  const analysis = await runAnalysisStep({
    plan,
    cache: activeCache,
    performanceOptions,
    options,
    reporter,
    files,
    config,
    onProgress: (done, total) =>
      spinner.update(formatAnalysisProgressMessage(done, total)),
    onFileProgress: createFileProgressLogger(
      plan,
      (line) => spinner.writeLine(line),
      process.cwd()
    ),
    onNotice: (msg) => spinner.writeLine(`${pc.yellow('[!]')} ${pc.yellow(msg)}`),
    onFileSkipped: (filePath) => skippedFiles.push(filePath),
    workerPaths: app.workerPaths,
    registry: app.ruleRegistry,
  });
  spinner.stop();

  return analysis ? { analysis, skippedFiles } : undefined;
}

function buildAnalyzeSummary(input: EmitAnalyzeReportInput): ResultSummary {
  const { session, execution, baselined, startTime } = input;
  const { plan, files, config } = session;
  const { skippedFiles } = execution;
  const scannedFiles = new Set([
    ...plan.tasks.map((task) => task.filePath),
    ...(plan.skippedTasks ?? []).map((task) => task.filePath),
  ]).size;

  return {
    scannedFiles,
    discoveredFiles: files.length,
    totalFiles: baselined.stats.totalFiles,
    totalTasks: plan.tasks.length + (plan.skippedTasks?.length ?? 0),
    cachedTasks: plan.precomputedAnalysis ? plan.tasks.length : undefined,
    totalErrors: baselined.stats.totalErrors,
    totalWarnings: baselined.stats.totalWarnings,
    failOnSeverity: config.failOnSeverity,
    maxWarnings: config.maxWarnings,
    suppressedByBaseline: baselined.suppressedCount || undefined,
    baselineStaleEntries: baselined.staleCount || undefined,
    skippedFiles: skippedFiles.length || undefined,
    skippedFilePaths: skippedFiles.length ? skippedFiles : undefined,
    duration: performance.now() - startTime,
  };
}

function emitAnalyzeReport(input: EmitAnalyzeReportInput): void {
  const { session, execution, baselined } = input;
  const { reporter, reporterFormat } = session;
  const summary = buildAnalyzeSummary(input);

  if (reporterFormat === 'console') reporter.summary(summary);
  reporter.parseErrors(execution.analysis.parseErrors);
  reporter.report(baselined.results);
  if (reporterFormat !== 'console') {
    reporter.step('❯ Writing report...');
    reporter.summary(summary);
  }
}

async function runAnalyzePipeline(
  app: NgCompassApplication,
  options: AnalyzeOptions,
  state: AnalyzeRunState
): Promise<number> {
  const session = await prepareAnalyzeSession(app, options, state);
  if (!session) return 1;

  const execution = await executeAnalysisWithProgress(app, session, options);
  if (!execution) return 1;

  const baselined = await applyBaselineStep({
    analysis: execution.analysis,
    plan: session.plan,
    scannedFiles: session.files,
    enabledRules: session.enabledRules,
    config: session.config,
    options,
    reporter: session.reporter,
    rootDir: process.cwd(),
  });
  if (!baselined) return 1;

  emitAnalyzeReport({ session, execution, baselined, startTime: state.startTime });
  if (!session.plan.precomputedAnalysis) {
    await saveToCacheStep({
      results: execution.analysis.results,
      cache: session.activeCache,
      options,
      reporter: session.reporter,
    });
  }

  return shouldFailAnalysis(session.config, baselined.stats) ||
    baselined.failedOnStale
    ? 1
    : 0;
}

async function finalizeAnalyzeRun(
  activeCache: CacheContext | undefined,
  baseCache: CacheContext,
  exitCode: number
): Promise<void> {
  if (activeCache && activeCache !== baseCache) {
    await activeCache.flush();
  }
  if (exitCode !== 0) exitWithError(exitCode);
}

export async function executeAnalyzeCommand(
  app: NgCompassApplication,
  options: AnalyzeOptions
): Promise<void> {
  const state: AnalyzeRunState = {
    reporter: app.createReporter(
      normalizeReporterFormat(options.format),
      buildReporterOptions(options)
    ),
    activeCache: app.cache,
    startTime: performance.now(),
  };
  let exitCode = 0;

  try {
    exitCode = await runAnalyzePipeline(app, options, state);
  } catch (error: unknown) {
    state.reporter.error(toError(error));
    exitCode = 1;
  } finally {
    await finalizeAnalyzeRun(state.activeCache, app.cache, exitCode);
  }
}
