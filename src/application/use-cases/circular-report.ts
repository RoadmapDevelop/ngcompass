import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import pc from 'picocolors';
import type { Reporter } from '../../reporters/index.js';
import { toJsonGraph } from './circular-export.js';

export type CircularFormat = 'console' | 'json';
export type ImportGraph = ReadonlyMap<string, ReadonlySet<string>>;

export const DEFAULT_CIRCULAR_DEPTH = 1;
const MAX_AMBIGUOUS_MATCHES = 10;

export interface GraphExportInput {
  readonly graph: ImportGraph;
  readonly cycles: ReadonlyArray<ReadonlyArray<string>>;
  readonly rootDir: string;
  readonly focus: string | undefined;
  readonly depth: number;
  readonly fileCount: number;
  readonly generatedAt: Date;
}

export function normalizeCircularFormat(
  format: string | undefined
): CircularFormat {
  if (format === 'json') return 'json';
  return 'console';
}

export function parseCircularDepth(
  raw: string | undefined
): number | undefined {
  if (raw === undefined) return DEFAULT_CIRCULAR_DEPTH;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) return undefined;
  return value;
}

export function resolveCircularFocus(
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
    .map((match) => `  ${toRelativeCircularPath(match)}`)
    .join('\n');
  reporter.error(
    new Error(
      `--focus: "${input}" matched ${matches.length} files; be more specific:\n${sample}`
    )
  );
  return undefined;
}

export async function emitCircularJsonExport(
  input: GraphExportInput,
  outputPath: string | undefined
): Promise<void> {
  const content = toJsonGraph(input);

  if (outputPath) {
    const finalPath = path.resolve(process.cwd(), outputPath);
    await fs.writeFile(finalPath, content, 'utf8');
    const relPath = path.relative(process.cwd(), finalPath) || finalPath;
    process.stderr.write(`${pc.green('❯')} Wrote JSON graph to ${relPath}\n`);
    return;
  }

  process.stdout.write(content);
}

export function emitCircularConsoleReport(
  cycles: ReadonlyArray<ReadonlyArray<string>>,
  focusFile: string | undefined,
  reporter: Reporter
): void {
  if (cycles.length > 0) {
    reporter.info(formatCyclesReport(cycles, process.cwd()));
    return;
  }

  if (focusFile) {
    reporter.info(
      `\n${pc.green('❯')} No circular dependencies found near ${pc.cyan(toRelativeCircularPath(focusFile))}.\n`
    );
    return;
  }

  reporter.info(`\n${pc.green('❯')} No circular dependencies found.\n`);
}

function formatCyclesReport(
  cycles: ReadonlyArray<ReadonlyArray<string>>,
  cwd: string
): string {
  const lines: string[] = [
    '',
    pc.red(
      `✖ Found ${cycles.length} circular ${pluralizeDependency(cycles.length)}`
    ),
    '',
  ];

  for (let i = 0; i < cycles.length; i++) {
    const cycle = cycles[i];
    const formatted = cycle
      .map((file) => pc.cyan(path.relative(cwd, file) || file))
      .join(pc.dim(' → '));

    lines.push(`${pc.dim(`${i + 1})`)} ${formatted}`);
  }
  lines.push('');
  return lines.join('\n');
}

function pluralizeDependency(n: number): string {
  return n === 1 ? 'dependency' : 'dependencies';
}

function normalizeSlashes(value: string): string {
  return value.replace(/\\/g, '/');
}

export function toRelativeCircularPath(file: string): string {
  const rel = path.relative(process.cwd(), file);
  return normalizeSlashes(rel || file);
}
