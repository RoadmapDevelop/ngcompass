import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import pc from 'picocolors';
import type { Reporter } from '../../reporters/index.js';
import type {
  FileComplexity,
  FunctionComplexity,
} from '../../analysis/index.js';

export type SortMetric = 'cyclomatic' | 'cognitive';

export const DEFAULT_COMPLEXITY_OUTPUT_PATH = 'ngcompass-complexity.json';
export const DEFAULT_COMPLEXITY_SORT: SortMetric = 'cognitive';

const CONSOLE_FILE_LIMIT = 15;
const CONSOLE_FUNCTION_LIMIT = 5;
const TWO_DECIMAL_FACTOR = 100;

export interface FileReport {
  readonly filePath: string;
  readonly fileCyclomatic: number;
  readonly fileCognitive: number;
  readonly maxCyclomatic: number;
  readonly maxCognitive: number;
  readonly functionCount: number;
  readonly functions: readonly FunctionComplexity[];
}

export interface ComplexityReport {
  readonly sortedBy: SortMetric;
  readonly min: number;
  readonly fileCount: number;
  readonly functionCount: number;
  readonly maxCyclomatic: number;
  readonly maxCognitive: number;
  readonly avgCyclomatic: number;
  readonly avgCognitive: number;
  readonly files: readonly FileReport[];
}

export function parseComplexityMin(
  raw: string | undefined
): number | undefined {
  if (raw === undefined) return 0;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) return undefined;
  return value;
}

export function parseComplexitySort(
  raw: string | undefined
): SortMetric | undefined {
  if (raw === undefined) return DEFAULT_COMPLEXITY_SORT;
  if (raw === 'cyclomatic' || raw === 'cognitive') return raw;
  return undefined;
}

function metricOf(fn: FunctionComplexity, sort: SortMetric): number {
  return sort === 'cyclomatic' ? fn.cyclomatic : fn.cognitive;
}

function worstMetric(fn: FunctionComplexity): number {
  return Math.max(fn.cyclomatic, fn.cognitive);
}

function buildFileReport(
  file: FileComplexity,
  sort: SortMetric,
  min: number
): FileReport | null {
  const included = file.functions.filter((fn) => worstMetric(fn) >= min);
  if (included.length === 0) return null;

  const ranked = [...included].sort(
    (a, b) =>
      metricOf(b, sort) - metricOf(a, sort) || worstMetric(b) - worstMetric(a)
  );

  let fileCyclomatic = 0;
  let fileCognitive = 0;
  let maxCyclomatic = 0;
  let maxCognitive = 0;
  for (const fn of ranked) {
    fileCyclomatic += fn.cyclomatic;
    fileCognitive += fn.cognitive;
    if (fn.cyclomatic > maxCyclomatic) maxCyclomatic = fn.cyclomatic;
    if (fn.cognitive > maxCognitive) maxCognitive = fn.cognitive;
  }

  return {
    filePath: file.filePath,
    fileCyclomatic,
    fileCognitive,
    maxCyclomatic,
    maxCognitive,
    functionCount: ranked.length,
    functions: ranked,
  };
}

function sortFileReports(files: FileReport[], sort: SortMetric): void {
  const fileMetric = (file: FileReport): number =>
    sort === 'cyclomatic' ? file.maxCyclomatic : file.maxCognitive;
  const fileSum = (file: FileReport): number =>
    sort === 'cyclomatic' ? file.fileCyclomatic : file.fileCognitive;
  files.sort(
    (a, b) => fileMetric(b) - fileMetric(a) || fileSum(b) - fileSum(a)
  );
}

function roundAverage(sum: number, count: number): number {
  if (count === 0) return 0;
  return Math.round((sum / count) * TWO_DECIMAL_FACTOR) / TWO_DECIMAL_FACTOR;
}

export function buildComplexityReport(
  fileComplexities: readonly FileComplexity[],
  sort: SortMetric,
  min: number
): ComplexityReport {
  const files: FileReport[] = [];
  let functionCount = 0;
  let maxCyclomatic = 0;
  let maxCognitive = 0;
  let sumCyclomatic = 0;
  let sumCognitive = 0;

  for (const file of fileComplexities) {
    const report = buildFileReport(file, sort, min);
    if (!report) continue;

    files.push(report);
    functionCount += report.functionCount;
    sumCyclomatic += report.fileCyclomatic;
    sumCognitive += report.fileCognitive;
    if (report.maxCyclomatic > maxCyclomatic) {
      maxCyclomatic = report.maxCyclomatic;
    }
    if (report.maxCognitive > maxCognitive) maxCognitive = report.maxCognitive;
  }

  sortFileReports(files, sort);

  return {
    sortedBy: sort,
    min,
    fileCount: files.length,
    functionCount,
    maxCyclomatic,
    maxCognitive,
    avgCyclomatic: roundAverage(sumCyclomatic, functionCount),
    avgCognitive: roundAverage(sumCognitive, functionCount),
    files,
  };
}

export function toComplexityJson(
  report: ComplexityReport,
  rootDir: string
): string {
  const payload = {
    rootDir,
    generatedAt: new Date().toISOString(),
    sortedBy: report.sortedBy,
    thresholds: { min: report.min },
    summary: {
      fileCount: report.fileCount,
      functionCount: report.functionCount,
      maxCyclomatic: report.maxCyclomatic,
      maxCognitive: report.maxCognitive,
      avgCyclomatic: report.avgCyclomatic,
      avgCognitive: report.avgCognitive,
    },
    files: report.files.map((file) => ({
      filePath: file.filePath,
      fileCyclomatic: file.fileCyclomatic,
      fileCognitive: file.fileCognitive,
      maxCyclomatic: file.maxCyclomatic,
      maxCognitive: file.maxCognitive,
      functionCount: file.functionCount,
      functions: file.functions.map((fn) => ({
        name: fn.name,
        kind: fn.kind,
        line: fn.line,
        column: fn.column,
        endLine: fn.endLine,
        lineCount: fn.lineCount,
        cyclomatic: fn.cyclomatic,
        cognitive: fn.cognitive,
      })),
    })),
  };

  return JSON.stringify(payload, null, 2) + '\n';
}

export async function writeComplexityJsonFile(
  json: string,
  outputPath: string | undefined,
  reporter: Reporter
): Promise<void> {
  reporter.step('❯ Writing complexity report...');
  const finalPath = path.resolve(
    process.cwd(),
    outputPath ?? DEFAULT_COMPLEXITY_OUTPUT_PATH
  );
  await fs.writeFile(finalPath, json, 'utf8');

  const relPath = path.relative(process.cwd(), finalPath) || finalPath;
  reporter.info(
    `\n${pc.green('❯')} Complexity report written to ${pc.cyan(relPath)}\n`
  );
}

function printFileComplexityReport(file: FileReport, reporter: Reporter): void {
  reporter.info(
    `\n${pc.cyan(file.filePath)} ` +
      pc.dim(
        `(cyclomatic ${file.fileCyclomatic}, cognitive ${file.fileCognitive})`
      )
  );
  const functions = file.functions.slice(0, CONSOLE_FUNCTION_LIMIT);
  for (const fn of functions) {
    reporter.info(
      `  ${pc.dim(`${fn.line}:${fn.column}`)} ${fn.name} ` +
        pc.dim(`[${fn.kind}]`) +
        ` — cyclomatic ${pc.yellow(String(fn.cyclomatic))}, ` +
        `cognitive ${pc.yellow(String(fn.cognitive))}`
    );
  }
  const remaining = file.functionCount - functions.length;
  if (remaining > 0) {
    reporter.info(pc.dim(`  …and ${remaining} more`));
  }
}

export function printComplexitySummary(
  report: ComplexityReport,
  reporter: Reporter
): void {
  if (report.fileCount === 0) {
    reporter.info(
      `No functions matched (min ${report.min}). Nothing to report.`
    );
    return;
  }

  reporter.info(
    `${pc.bold('Complexity summary')} — ${report.functionCount} functions in ` +
      `${report.fileCount} files (sorted by ${report.sortedBy})`
  );
  reporter.info(
    `  max cyclomatic ${pc.yellow(String(report.maxCyclomatic))}, ` +
      `max cognitive ${pc.yellow(String(report.maxCognitive))}, ` +
      `avg cyclomatic ${report.avgCyclomatic}, avg cognitive ${report.avgCognitive}`
  );

  const shown = report.files.slice(0, CONSOLE_FILE_LIMIT);
  for (const file of shown) {
    printFileComplexityReport(file, reporter);
  }

  const remainingFiles = report.fileCount - shown.length;
  if (remainingFiles > 0) {
    reporter.info(pc.dim(`\n…and ${remainingFiles} more files`));
  }
}
