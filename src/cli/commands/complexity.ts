import process from 'node:process';
import { Command } from 'commander';
import { CacheContext, createRuntimeCache } from '../../infrastructure/index.js';
import { getReporter, type Reporter } from '../../reporters/index.js';
import {
  computeProjectComplexity,
  type FileComplexity,
} from '../../application/index.js';
import { Spinner } from '../../application/index.js';
import { exitWithError } from '../../application/index.js';
import { loadConfigurationStep, discoverFilesStep } from '../../application/index.js';
import {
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
    .action(async (rawOptions: ComplexityOptions) => {
      const reporter = getReporter(rawOptions.stdout ? 'json' : 'console', {});
      let activeCache: CacheContext | undefined = cache;
      let exitCode = 0;

      try {
        const min = parseComplexityMin(rawOptions.min);
        if (min === undefined) {
          reporter.error(new Error('--min must be a non-negative integer'));
          exitCode = 1;
          return;
        }

        const sort = parseComplexitySort(rawOptions.sort);
        if (sort === undefined) {
          reporter.error(
            new Error('--sort must be "cyclomatic" or "cognitive"')
          );
          exitCode = 1;
          return;
        }

        const stepOptions = {
          profile: rawOptions.profile,
          force: rawOptions.force,
        };

        const configResult = await loadConfigurationStep(
          stepOptions,
          cache,
          reporter
        );
        if (!configResult) {
          exitCode = 1;
          return;
        }

        activeCache = createRuntimeCache(configResult.config, process.cwd());

        const files = await discoverFilesStep(
          configResult.config,
          stepOptions,
          activeCache,
          reporter
        );
        if (!files) {
          exitCode = 1;
          return;
        }

        const fileComplexities = await analyzeComplexity(files, reporter);
        const report = buildComplexityReport(fileComplexities, sort, min);

        if (rawOptions.stdout) {
          process.stdout.write(toComplexityJson(report, process.cwd()));
          return;
        }

        printComplexitySummary(report, reporter);
        await writeComplexityJsonFile(
          toComplexityJson(report, process.cwd()),
          rawOptions.output,
          reporter
        );
      } catch (error: unknown) {
        reporter.error(
          error instanceof Error ? error : new Error(String(error))
        );
        exitCode = 1;
      } finally {
        if (activeCache && activeCache !== cache) {
          await activeCache.flush();
        }
        if (exitCode !== 0) {
          exitWithError(exitCode);
        }
      }
    });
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
