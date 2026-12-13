import path from 'node:path';
import process from 'node:process';
import pc from 'picocolors';
import {
  createEmptyBaseline,
  loadBaseline,
  saveBaseline,
  type BaselineScope,
} from '../baseline/index.js';
import { CacheContext, createRuntimeCache } from '../../infrastructure/index.js';
import type {
  AnalysisResult,
  BaselineFile,
  NormalizedAnalyzerConfig,
} from '../../core/index.js';
import type { ExecutionPlanOutput } from '../../analysis/index.js';
import { getReporter, type Reporter } from '../../reporters/index.js';
import { Spinner } from './spinner.js';
import type { AnalyzeOptions } from './models/index.js';
import {
  buildBaselineScope,
  describeBaselineError,
} from './analyze/baseline.js';
import { resolvePerformanceOptions } from './analyze/options.js';
import {
  buildPlanStep,
  discoverFilesStep,
  loadConfigurationStep,
  resolveRulesStep,
  runAnalysisStep,
} from './analyze/steps.js';
import { exitWithError } from './exit.js';
import type { NgCompassApplication } from '../composition/create-ngcompass.js';

export interface BaselineCommandOptions {
  readonly profile?: string;
  readonly rule?: string;
  readonly path?: string;
  readonly force?: boolean;
  readonly top?: string;
  readonly maxWorkers?: string;
  readonly skipTypeCheck?: boolean;
  readonly debug?: boolean;
}

export interface ColdRun {
  readonly config: NormalizedAnalyzerConfig;
  readonly plan: ExecutionPlanOutput;
  readonly analysis: AnalysisResult;
  readonly scope: BaselineScope;
}

const DEFAULT_FILES_PER_RULE = 3;

interface BaselineRunContext {
  readonly config: NormalizedAnalyzerConfig;
  readonly analyzeOptions: AnalyzeOptions;
  readonly runtimeCache: CacheContext | undefined;
  readonly performanceOptions: { readonly maxWorkers: number };
  readonly reporter: Reporter;
  readonly app: NgCompassApplication;
}

interface PreparedBaselinePlan {
  readonly files: ReadonlyArray<string>;
  readonly plan: ExecutionPlanOutput;
  readonly scope: BaselineScope;
}

function toBaselineAnalyzeOptions(
  options: BaselineCommandOptions
): AnalyzeOptions {
  return {
    profile: options.profile,
    rule: options.rule,
    force: true,
    debug: options.debug,
    maxWorkers: options.maxWorkers,
    skipTypeCheck: options.skipTypeCheck,
  };
}

function validateNonEmptyBaselineScope(
  scope: BaselineScope,
  files: ReadonlyArray<string>,
  reporter: Reporter
): boolean {
  if (scope.files.size > 0 || files.length === 0) return true;
  reporter.error(
    new Error(
      'The execution plan produced no tasks for the discovered files, so a baseline written now would be empty. This is a bug - please report it.'
    )
  );
  return false;
}

async function prepareBaselinePlan(
  ctx: BaselineRunContext
): Promise<PreparedBaselinePlan | null> {
  const { config, analyzeOptions, runtimeCache, reporter, app } = ctx;
  const files = await discoverFilesStep({
    config,
    options: analyzeOptions,
    cache: runtimeCache,
    reporter,
  });
  if (!files) return null;

  const rules = await resolveRulesStep({
    config,
    options: analyzeOptions,
    reporter,
    registry: app.ruleRegistry,
  });
  if (!rules) return null;

  const plan = await buildPlanStep({
    files,
    rules,
    cache: runtimeCache,
    options: analyzeOptions,
    reporter,
    config,
    maxWorkers: ctx.performanceOptions.maxWorkers,
  });
  if (!plan) return null;

  const scope = buildBaselineScope(plan, files, rules);
  if (!validateNonEmptyBaselineScope(scope, files, reporter)) return null;
  return { files, plan, scope };
}

export async function runBaselineColdAnalysis(
  options: BaselineCommandOptions,
  app: NgCompassApplication
): Promise<ColdRun | null> {
  const analyzeOptions = toBaselineAnalyzeOptions(options);
  const reporter = getReporter('console', {});
  const configResult = await loadConfigurationStep({
    options: analyzeOptions,
    cache: app.cache,
    reporter,
    registry: app.ruleRegistry,
  });
  if (!configResult) return abortBaseline();

  const { config } = configResult;
  const runtimeCache = createRuntimeCache(config, process.cwd());
  const ctx: BaselineRunContext = {
    config,
    analyzeOptions,
    runtimeCache,
    performanceOptions: resolvePerformanceOptions(analyzeOptions, config),
    reporter,
    app,
  };

  const prepared = await prepareBaselinePlan(ctx);
  if (!prepared) return abortBaseline();

  const analysis = await runColdExecution(ctx, prepared);
  if (!analysis) return abortBaseline();

  await runtimeCache?.flush();
  return { config, plan: prepared.plan, analysis, scope: prepared.scope };
}

async function runColdExecution(
  ctx: BaselineRunContext,
  prepared: PreparedBaselinePlan
): Promise<AnalysisResult | null> {
  const spinner = new Spinner(process.stderr);
  spinner.start('Running a full analysis for the baseline...');

  const analysis = await runAnalysisStep({
    plan: prepared.plan,
    cache: ctx.runtimeCache,
    performanceOptions: ctx.performanceOptions,
    options: ctx.analyzeOptions,
    reporter: ctx.reporter,
    files: prepared.files,
    config: ctx.config,
    onProgress: () => {},
    onFileProgress: () => {},
    onNotice: (message: string) =>
      spinner.writeLine(pc.yellow(`[!] ${message}`)),
    onFileSkipped: () => {},
    workerPaths: ctx.app.workerPaths,
    registry: ctx.app.ruleRegistry,
  });

  spinner.stop();
  return analysis;
}

function abortBaseline(): null {
  exitWithError();
  return null;
}

export async function readExistingOrEmptyBaseline(
  baselinePath: string
): Promise<BaselineFile | null> {
  const existing = await loadBaseline(baselinePath, process.cwd());
  if (existing.ok) return existing.data;
  if (existing.error.kind === 'BaselineNotFound') return createEmptyBaseline();

  failBaseline(describeBaselineError(existing.error));
  return null;
}

export async function writeBaselineResult(
  baseline: BaselineFile,
  baselinePath: string,
  scope: BaselineScope
): Promise<void> {
  const saved = await saveBaseline(baseline, baselinePath, process.cwd());
  if (!saved.ok) {
    failBaseline(describeBaselineError(saved.error));
    return;
  }

  const { files, violations } = summarizeBaselineCounts(baseline);
  writeBaselineLine(
    `${pc.green('❯')} Baseline written: ${relativeBaselinePath(saved.data)}`
  );
  writeBaselineLine(
    pc.dim(
      `  ${pluralizeCount(violations, 'violation')} recorded across ${pluralizeCount(files, 'file')} (${pluralizeCount(scope.rules.size, 'rule')} scanned)`
    )
  );
}

export function summarizeBaselineCounts(baseline: BaselineFile): {
  readonly files: number;
  readonly violations: number;
} {
  let violations = 0;
  const fileKeys = Object.keys(baseline.entries);

  for (const filePath of fileKeys) {
    const counts = baseline.entries[filePath];
    for (const ruleName of Object.keys(counts)) {
      violations += counts[ruleName];
    }
  }

  return { files: fileKeys.length, violations };
}

export function countUnscannedBaselineEntries(
  baseline: BaselineFile,
  scope: BaselineScope
): number {
  const scannedKeys = new Set<string>();
  for (const file of scope.files) {
    scannedKeys.add(path.relative(process.cwd(), file).replace(/\\/g, '/'));
  }

  let count = 0;
  for (const fileKey of Object.keys(baseline.entries)) {
    if (!scannedKeys.has(fileKey)) count++;
  }
  return count;
}

function pluralizeCount(count: number, noun: string): string {
  return `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`;
}

export function resolveBaselineOptionPath(
  options: BaselineCommandOptions,
  config: NormalizedAnalyzerConfig
): string {
  return options.path ?? config.baseline.path;
}

export function parseBaselineTop(value: string | undefined): number {
  if (value === undefined) return DEFAULT_FILES_PER_RULE;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_FILES_PER_RULE;
}

export function relativeBaselinePath(absolutePath: string): string {
  return path.relative(process.cwd(), absolutePath) || absolutePath;
}

export function writeBaselineLine(line: string): void {
  process.stdout.write(`${line}\n`);
}

export function failBaseline(message: string): void {
  process.stderr.write(`${pc.red('×')} ${message}\n`);
  exitWithError();
}
