import process from 'node:process';
import { Command } from 'commander';
import { CacheContext, createRuntimeCache } from '../../infrastructure/index.js';
import { getReporter, type Reporter } from '../../reporters/index.js';
import {
  computeProjectComplexity,
  type FileComplexity,
  Spinner,
  exitWithError,
  loadConfigurationStep,
  discoverFilesStep,
  buildComplexityReport,
  DEFAULT_COMPLEXITY_OUTPUT_PATH,
  DEFAULT_COMPLEXITY_SORT,
  parseComplexityMin,
  parseComplexitySort,
  printComplexitySummary,
  toComplexityJson,
  writeComplexityJsonFile,
} from '../../application/index.js';

interface ComplexityOptions {
  readonly profile?: string;
  readonly force?: boolean;
  readonly output?: string;
  readonly stdout?: boolean;
  readonly min?: string;
  readonly sort?: string;
}

interface ComplexityRunState {
  readonly reporter: Reporter;
  activeCache: CacheContext | undefined;
}

type ComplexitySortMetric = NonNullable<ReturnType<typeof parseComplexitySort>>;
type ComplexityReport = ReturnType<typeof buildComplexityReport>;

export function registerComplexityCommand(
  program: Command,
  cache: CacheContext
): void {
  program
    .command('complexity')
    .description(
      'Report cyclomatic and cognitive complexity per function, grouped by file'
    )
    .option('-p, --profile <name>', 'Configuration profile to run')
    .option('--force', 'Ignore cached results and re-run all checks')
    .option(
      '--min <n>',
      'Only include functions whose worst metric is at least n'
    )
    .option(
      '--sort <metric>',
      `Ranking metric: cyclomatic | cognitive (default: ${DEFAULT_COMPLEXITY_SORT})`
    )
    .option(
      '--output <path>',
      `Output path for the JSON file (default: ${DEFAULT_COMPLEXITY_OUTPUT_PATH})`
    )
    .option('--stdout', 'Write JSON to stdout instead of a file')
    .action((rawOptions: ComplexityOptions) =>
      executeComplexityCommand(cache, rawOptions)
    );
}

async function executeComplexityCommand(
  cache: CacheContext,
  rawOptions: ComplexityOptions
): Promise<void> {
  const reporter = getReporter(rawOptions.stdout ? 'json' : 'console', {});
  const state: ComplexityRunState = { reporter, activeCache: cache };
  let exitCode = 0;

  try {
    exitCode = await runComplexityPipeline(cache, rawOptions, state);
  } catch (error: unknown) {
    reporter.error(error instanceof Error ? error : new Error(String(error)));
    exitCode = 1;
  } finally {
    await finalizeComplexityRun(state.activeCache, cache, exitCode);
  }
}

function parseComplexityFilters(
  rawOptions: ComplexityOptions,
  reporter: Reporter
): { readonly min: number; readonly sort: ComplexitySortMetric } | undefined {
  const min = parseComplexityMin(rawOptions.min);
  if (min === undefined) {
    reporter.error(new Error('--min must be a non-negative integer'));
    return undefined;
  }

  const sort = parseComplexitySort(rawOptions.sort);
  if (sort === undefined) {
    reporter.error(new Error('--sort must be "cyclomatic" or "cognitive"'));
    return undefined;
  }

  return { min, sort };
}

async function loadComplexityFiles(
  cache: CacheContext,
  rawOptions: ComplexityOptions,
  state: ComplexityRunState
): Promise<readonly string[] | undefined> {
  const stepOptions = {
    profile: rawOptions.profile,
    force: rawOptions.force,
  };
  const configResult = await loadConfigurationStep({
    options: stepOptions,
    cache,
    reporter: state.reporter,
  });
  if (!configResult) return undefined;

  state.activeCache = createRuntimeCache(configResult.config, process.cwd());
  const files = await discoverFilesStep({
    config: configResult.config,
    options: stepOptions,
    cache: state.activeCache,
    reporter: state.reporter,
  });
  return files ?? undefined;
}

async function emitComplexityOutput(
  report: ComplexityReport,
  rawOptions: ComplexityOptions,
  reporter: Reporter
): Promise<void> {
  const json = toComplexityJson(report, process.cwd());
  if (rawOptions.stdout) {
    process.stdout.write(json);
    return;
  }

  printComplexitySummary(report, reporter);
  await writeComplexityJsonFile(json, rawOptions.output, reporter);
}

async function runComplexityPipeline(
  cache: CacheContext,
  rawOptions: ComplexityOptions,
  state: ComplexityRunState
): Promise<number> {
  const filters = parseComplexityFilters(rawOptions, state.reporter);
  if (!filters) return 1;

  const files = await loadComplexityFiles(cache, rawOptions, state);
  if (!files) return 1;

  const fileComplexities = await analyzeComplexity(files, state.reporter);
  const report = buildComplexityReport(
    fileComplexities,
    filters.sort,
    filters.min
  );
  await emitComplexityOutput(report, rawOptions, state.reporter);
  return 0;
}

async function finalizeComplexityRun(
  activeCache: CacheContext | undefined,
  baseCache: CacheContext,
  exitCode: number
): Promise<void> {
  if (activeCache && activeCache !== baseCache) {
    await activeCache.flush();
  }
  if (exitCode !== 0) {
    exitWithError(exitCode);
  }
}

async function analyzeComplexity(
  files: ReadonlyArray<string>,
  reporter: Reporter
): Promise<readonly FileComplexity[]> {
  reporter.step('❯ Measuring code complexity...');

  const spinner = new Spinner(process.stderr);
  spinner.start(`Parsing ${files.length} files and scoring functions...`);

  const result = await computeProjectComplexity(files, {
    rootDir: process.cwd(),
    onProgress: (done, total) => {
      const pct = ((done / total) * 100).toFixed(0);
      spinner.update(`Scoring functions (${done}/${total} — ${pct}%)...`);
    },
  });

  spinner.stop();
  return result;
}
