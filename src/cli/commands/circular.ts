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
  Spinner,
  exitWithError,
  loadConfigurationStep,
  discoverFilesStep,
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

interface CircularRunState {
  activeCache: CacheContext | undefined;
}

interface CircularPipelineInput {
  readonly cache: CacheContext;
  readonly rawOptions: CircularOptions;
  readonly isJsonOutput: boolean;
  readonly reporter: Reporter;
  readonly state: CircularRunState;
}

interface CircularOutputPayload {
  readonly importGraph: ImportGraph;
  readonly neighborhood: ReadonlySet<string> | undefined;
  readonly cycles: string[][];
  readonly focusFile: string | undefined;
  readonly depth: number;
  readonly fileCount: number;
  readonly isJsonOutput: boolean;
  readonly outputPath: string | undefined;
  readonly reporter: Reporter;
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
    .action((rawOptions: CircularOptions) =>
      executeCircularCommand(cache, rawOptions)
    );
}

async function executeCircularCommand(
  cache: CacheContext,
  rawOptions: CircularOptions
): Promise<void> {
  const format = normalizeCircularFormat(rawOptions.format);
  const isJsonOutput = format === 'json';
  const reporter = getReporter(isJsonOutput ? 'json' : 'console', {});
  const state: CircularRunState = { activeCache: cache };
  let exitCode = 0;

  try {
    exitCode = await runCircularPipeline({
      cache,
      rawOptions,
      isJsonOutput,
      reporter,
      state,
    });
  } catch (error: unknown) {
    reporter.error(error instanceof Error ? error : new Error(String(error)));
    exitCode = 1;
  } finally {
    await finalizeCircularRun(state.activeCache, cache, exitCode);
  }
}

async function loadCircularInputs(
  input: CircularPipelineInput
): Promise<
  | { readonly files: readonly string[]; readonly parserOptions: ParserOptions | undefined }
  | undefined
> {
  const stepOptions = {
    profile: input.rawOptions.profile,
    force: input.rawOptions.force,
  };
  const configResult = await loadConfigurationStep({
    options: stepOptions,
    cache: input.cache,
    reporter: input.reporter,
  });
  if (!configResult) return undefined;

  const { config } = configResult;
  const activeCache = createRuntimeCache(config, process.cwd());
  input.state.activeCache = activeCache;

  const files = await discoverFilesStep({
    config,
    options: stepOptions,
    cache: activeCache,
    reporter: input.reporter,
  });
  return files ? { files, parserOptions: config.parserOptions } : undefined;
}

async function emitCircularOutput(
  payload: CircularOutputPayload
): Promise<void> {
  if (!payload.isJsonOutput) {
    emitCircularConsoleReport(
      payload.cycles,
      payload.focusFile,
      payload.reporter
    );
    return;
  }

  const graph = payload.neighborhood
    ? scopeGraphToNodes(payload.importGraph, payload.neighborhood)
    : payload.importGraph;

  await emitCircularJsonExport(
    {
      graph,
      cycles: payload.cycles,
      rootDir: process.cwd(),
      focus: payload.focusFile
        ? toRelativeCircularPath(payload.focusFile)
        : undefined,
      depth: payload.depth,
      fileCount: payload.fileCount,
      generatedAt: new Date(),
    },
    payload.outputPath
  );
}

async function computeScopedCycles(
  importGraph: ImportGraph,
  focusFile: string | undefined,
  depth: number
): Promise<{
  readonly neighborhood: ReadonlySet<string> | undefined;
  readonly cycles: string[][];
}> {
  const neighborhood = focusFile
    ? collectNeighborhood(importGraph, focusFile, depth)
    : undefined;
  const allCycles = await detectCycles(importGraph);
  const cycles = neighborhood
    ? filterCyclesByNeighborhood(allCycles, neighborhood)
    : allCycles;
  return { neighborhood, cycles };
}

async function runCircularPipeline(
  input: CircularPipelineInput
): Promise<number> {
  const depth = parseCircularDepth(input.rawOptions.depth);
  if (depth === undefined) {
    input.reporter.error(new Error('--depth must be a non-negative integer'));
    return 1;
  }

  const loaded = await loadCircularInputs(input);
  if (!loaded) return 1;

  const importGraph = await buildGraph(loaded.files, loaded.parserOptions, input.reporter);
  const focusFile = resolveCircularFocus(importGraph, input.rawOptions.focus, input.reporter);
  if (input.rawOptions.focus && !focusFile) return 1;

  const { neighborhood, cycles } = await computeScopedCycles(importGraph, focusFile, depth);
  await emitCircularOutput({
    importGraph,
    neighborhood,
    cycles,
    focusFile,
    depth,
    fileCount: loaded.files.length,
    isJsonOutput: input.isJsonOutput,
    outputPath: input.rawOptions.output,
    reporter: input.reporter,
  });

  return cycles.length > 0 ? 1 : 0;
}

async function finalizeCircularRun(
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
