import process from 'node:process';
import { Command } from 'commander';
import { CacheContext, createRuntimeCache } from '../../infrastructure/index.js';
import type { ParserOptions } from '../../core/index.js';
import { getReporter, type Reporter } from '../../reporters/index.js';
import {
  buildImportGraphOxc,
  findCircularDependencies,
  collectNeighborhood,
  scopeGraphToNodes,
  filterCyclesByNeighborhood,
} from '../../application/index.js';
import { Spinner } from '../../application/index.js';
import { exitWithError } from '../../application/index.js';
import { loadConfigurationStep, discoverFilesStep } from '../../application/index.js';
import {
  DEFAULT_CIRCULAR_DEPTH,
  emitCircularConsoleReport,
  emitCircularJsonExport,
  normalizeCircularFormat,
  parseCircularDepth,
  resolveCircularFocus,
  toRelativeCircularPath,
  type ImportGraph,
} from '../../application/index.js';

interface CircularOptions {
  readonly profile?: string;
  readonly force?: boolean;
  readonly format?: string;
  readonly output?: string;
  readonly focus?: string;
  readonly depth?: string;
}

export function registerCircularCommand(
  program: Command,
  cache: CacheContext
): void {
  program
    .command('circular')
    .description('Detect circular dependencies in the project import graph')
    .option('-p, --profile <name>', 'Configuration profile to run')
    .option('--force', 'Ignore cached results and re-run all checks')
    .option('--format <fmt>', 'Reporter format: console | json')
    .option('--focus <file>', 'Scope to a file and its import neighborhood')
    .option(
      '--depth <n>',
      `Neighborhood radius in import hops for --focus (default: ${DEFAULT_CIRCULAR_DEPTH})`
    )
    .option(
      '--output <path>',
      'Write the report/export to a file instead of stdout'
    )
    .action(async (rawOptions: CircularOptions) => {
      const format = normalizeCircularFormat(rawOptions.format);
      const isJsonOutput = format === 'json';
      const reporter = getReporter(isJsonOutput ? 'json' : 'console', {});
      let activeCache: CacheContext | undefined = cache;
      let exitCode = 0;

      try {
        const depth = parseCircularDepth(rawOptions.depth);
        if (depth === undefined) {
          reporter.error(new Error('--depth must be a non-negative integer'));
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

        const { config } = configResult;
        activeCache = createRuntimeCache(config, process.cwd());

        const files = await discoverFilesStep(
          config,
          stepOptions,
          activeCache,
          reporter
        );
        if (!files) {
          exitCode = 1;
          return;
        }

        const importGraph = await buildGraph(
          files,
          config.parserOptions,
          reporter
        );

        const focusFile = resolveCircularFocus(
          importGraph,
          rawOptions.focus,
          reporter
        );
        if (rawOptions.focus && !focusFile) {
          exitCode = 1;
          return;
        }

        const neighborhood = focusFile
          ? collectNeighborhood(importGraph, focusFile, depth)
          : undefined;

        const allCycles = await detectCycles(importGraph);
        const cycles = neighborhood
          ? filterCyclesByNeighborhood(allCycles, neighborhood)
          : allCycles;

        if (isJsonOutput) {
          await emitCircularJsonExport(
            {
              graph: neighborhood
                ? scopeGraphToNodes(importGraph, neighborhood)
                : importGraph,
              cycles,
              rootDir: process.cwd(),
              focus: focusFile ? toRelativeCircularPath(focusFile) : undefined,
              depth,
              fileCount: files.length,
              generatedAt: new Date(),
            },
            rawOptions.output
          );
        } else {
          emitCircularConsoleReport(cycles, focusFile, reporter);
        }

        if (cycles.length > 0) {
          exitCode = 1;
        }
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

async function buildGraph(
  files: ReadonlyArray<string>,
  parserOptions: ParserOptions | undefined,
  reporter: Reporter
): Promise<ImportGraph> {
  reporter.step('❯ Analyzing import graph for circular dependencies...');

  const spinner = new Spinner(process.stderr);
  spinner.start(`Parsing ${files.length} files and building import graph...`);

  const { importGraph } = await buildImportGraphOxc(files, {
    rootDir: process.cwd(),
    parserOptions,
    onProgress: (done, total) => {
      const pct = ((done / total) * 100).toFixed(0);
      spinner.update(`Parsing files (${done}/${total} — ${pct}%)...`);
    },
  });

  spinner.stop();
  return importGraph;
}

async function detectCycles(graph: ImportGraph): Promise<string[][]> {
  await new Promise((resolve) => setImmediate(resolve));
  return findCircularDependencies(graph);
}
