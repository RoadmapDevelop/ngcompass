import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { Command } from 'commander';
import pc from 'picocolors';
import {
  CacheContext,
  createRuntimeCache,
} from '../../infrastructure/index.js';
import type { ParserOptions } from '../../core/index.js';
import { getReporter, type Reporter } from '../../reporters/index.js';
import {
  buildImportGraphOxc,
  collectNeighborhood,
  scopeGraphToNodes,
  Spinner,
  exitWithError,
  loadConfigurationStep,
  discoverFilesStep,
  toJsonGraph,
} from '../../application/index.js';

type ImportGraph = ReadonlyMap<string, ReadonlySet<string>>;

const DEFAULT_DEPTH = 2;
const DEFAULT_OUTPUT_PATH = 'ngcompass-graph.json';
const MAX_AMBIGUOUS_MATCHES = 10;

interface GraphOptions {
  readonly profile?: string;
  readonly force?: boolean;
  readonly output?: string;
  readonly focus?: string;
  readonly depth?: string;
  readonly stdout?: boolean;
}

interface GraphRunState {
  readonly reporter: Reporter;
  activeCache: CacheContext | undefined;
}

export function registerGraphCommand(
  program: Command,
  cache: CacheContext
): void {
  program
    .command('graph')
    .description('Export the project dependency graph as JSON')
    .option('-p, --profile <name>', 'Configuration profile to run')
    .option('--force', 'Ignore cached results and re-run all checks')
    .option('--focus <file>', 'Scope the graph to a file and its neighborhood')
    .option(
      '--depth <n>',
      `Neighborhood radius in import hops for --focus (default: ${DEFAULT_DEPTH})`
    )
    .option(
      '--output <path>',
      `Output path for the JSON file (default: ${DEFAULT_OUTPUT_PATH})`
    )
    .option('--stdout', 'Write JSON to stdout instead of a file')
    .action((rawOptions: GraphOptions) =>
      executeGraphCommand(cache, rawOptions)
    );
}

async function executeGraphCommand(
  cache: CacheContext,
  rawOptions: GraphOptions
): Promise<void> {
  const reporter = getReporter(rawOptions.stdout ? 'json' : 'console', {});
  const state: GraphRunState = { reporter, activeCache: cache };
  let exitCode = 0;

  try {
    exitCode = await runGraphPipeline(cache, rawOptions, state);
  } catch (error: unknown) {
    reporter.error(error instanceof Error ? error : new Error(String(error)));
    exitCode = 1;
  } finally {
    await finalizeGraphRun(state.activeCache, cache, exitCode);
  }
}

async function loadGraphInputs(
  cache: CacheContext,
  rawOptions: GraphOptions,
  state: GraphRunState
): Promise<
  | {
      readonly files: readonly string[];
      readonly parserOptions: ParserOptions | undefined;
    }
  | undefined
> {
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

  const { config } = configResult;
  state.activeCache = createRuntimeCache(config, process.cwd());

  const files = await discoverFilesStep({
    config,
    options: stepOptions,
    cache: state.activeCache,
    reporter: state.reporter,
  });
  return files ? { files, parserOptions: config.parserOptions } : undefined;
}

interface GraphOutputInput {
  readonly graph: ImportGraph;
  readonly focusFile: string | undefined;
  readonly depth: number;
  readonly fileCount: number;
  readonly rawOptions: GraphOptions;
  readonly reporter: Reporter;
}

async function emitGraphOutput(input: GraphOutputInput): Promise<void> {
  const json = toJsonGraph({
    graph: input.graph,
    rootDir: process.cwd(),
    focus: input.focusFile ? toRelative(input.focusFile) : undefined,
    depth: input.depth,
    fileCount: input.fileCount,
    generatedAt: new Date(),
  });

  if (input.rawOptions.stdout) {
    process.stdout.write(json);
    return;
  }
  await writeJsonFile(json, input.rawOptions.output, input.reporter);
}

async function runGraphPipeline(
  cache: CacheContext,
  rawOptions: GraphOptions,
  state: GraphRunState
): Promise<number> {
  const depth = parseDepth(rawOptions.depth);
  if (depth === undefined) {
    state.reporter.error(new Error('--depth must be a non-negative integer'));
    return 1;
  }

  const loaded = await loadGraphInputs(cache, rawOptions, state);
  if (!loaded) return 1;

  const fullGraph = await buildGraph(
    loaded.files,
    loaded.parserOptions,
    state.reporter
  );
  const focusFile = resolveFocus(fullGraph, rawOptions.focus, state.reporter);
  if (rawOptions.focus && !focusFile) return 1;

  const graph = focusFile
    ? scopeGraphToNodes(
        fullGraph,
        collectNeighborhood(fullGraph, focusFile, depth)
      )
    : fullGraph;

  await emitGraphOutput({
    graph,
    focusFile,
    depth,
    fileCount: loaded.files.length,
    rawOptions,
    reporter: state.reporter,
  });
  return 0;
}

async function finalizeGraphRun(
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

function parseDepth(raw: string | undefined): number | undefined {
  if (raw === undefined) return DEFAULT_DEPTH;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) return undefined;
  return value;
}

async function buildGraph(
  files: ReadonlyArray<string>,
  parserOptions: ParserOptions | undefined,
  reporter: Reporter
): Promise<ImportGraph> {
  reporter.step('❯ Building project import graph...');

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

function resolveFocus(
  graph: ImportGraph,
  input: string | undefined,
  reporter: Reporter
): string | undefined {
  if (!input) return undefined;

  const absolute = normalizeSlashes(path.resolve(process.cwd(), input));
  if (graph.has(absolute)) return absolute;

  const needle = normalizeSlashes(input);
  const matches: string[] = [];
  for (const key of graph.keys()) {
    if (key.includes(needle)) matches.push(key);
  }

  if (matches.length === 1) return matches[0];

  if (matches.length === 0) {
    reporter.error(
      new Error(`--focus: no file in the import graph matches "${input}"`)
    );
    return undefined;
  }

  const sample = matches
    .slice(0, MAX_AMBIGUOUS_MATCHES)
    .map((match) => `  ${toRelative(match)}`)
    .join('\n');
  reporter.error(
    new Error(
      `--focus: "${input}" matched ${matches.length} files; be more specific:\n${sample}`
    )
  );
  return undefined;
}

async function writeJsonFile(
  json: string,
  outputPath: string | undefined,
  reporter: Reporter
): Promise<void> {
  reporter.step('❯ Writing dependency graph...');
  const finalPath = path.resolve(
    process.cwd(),
    outputPath ?? DEFAULT_OUTPUT_PATH
  );
  await fs.writeFile(finalPath, json, 'utf8');

  const relPath = path.relative(process.cwd(), finalPath) || finalPath;
  reporter.info(
    `\n${pc.green('❯')} Dependency graph written to ${pc.cyan(relPath)}\n`
  );
}

function normalizeSlashes(value: string): string {
  return value.replace(/\\/g, '/');
}

function toRelative(file: string): string {
  const rel = path.relative(process.cwd(), file);
  return normalizeSlashes(rel || file);
}
