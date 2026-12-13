/**
 * @fileoverview Single-command CLI entry point for ARC-02 performance & memory benchmarks.
 *
 * Usage:
 *   pnpm benchmark [-- --features 40 --iterations 3 --max-workers 2]
 *   pnpm benchmark:compare
 *   pnpm benchmark:update-baseline
 *
 * Emits structured JSON to stdout and human-readable status/summaries to stderr.
 */
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  runBenchmarkSuite,
  type BenchmarkReport,
} from './benchmark-runner.js';
import {
  DEFAULT_BASELINE_PATH,
  buildBaselineSnapshot,
  compareAgainstBaseline,
  evaluateRelativeInvariants,
  formatComparisonSummary,
  readBenchmarkBaseline,
  writeBenchmarkBaseline,
  type BenchmarkComparisonResult,
  type RelativeInvariantResult,
} from './comparator.js';
import {
  verifyBenchmarkParity,
  type ParityVerificationResult,
} from './parity-checker.js';

interface CliFlags {
  readonly featureCount?: number;
  readonly iterations?: number;
  readonly maxWorkers?: number;
  readonly compare: boolean;
  readonly updateBaseline: boolean;
  readonly baselinePath: string;
  readonly outputPath?: string;
}

interface BenchmarkCliPayload {
  readonly report: BenchmarkReport;
  readonly parity: ParityVerificationResult;
  readonly relative: RelativeInvariantResult;
  readonly comparison?: BenchmarkComparisonResult;
}

function parsePositiveInt(raw: string | undefined, flag: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Expected positive integer for ${flag}, got "${raw ?? ''}"`);
  }
  return value;
}

function parseFlags(argv: readonly string[]): CliFlags {
  let featureCount: number | undefined;
  let iterations: number | undefined;
  let maxWorkers: number | undefined;
  let compare = false;
  let updateBaseline = false;
  let baselinePath = DEFAULT_BASELINE_PATH;
  let outputPath: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--features') {
      featureCount = parsePositiveInt(argv[++i], '--features');
    } else if (arg === '--iterations') {
      iterations = parsePositiveInt(argv[++i], '--iterations');
    } else if (arg === '--max-workers') {
      maxWorkers = parsePositiveInt(argv[++i], '--max-workers');
    } else if (arg === '--compare') {
      compare = true;
    } else if (arg === '--update-baseline') {
      updateBaseline = true;
    } else if (arg === '--baseline') {
      baselinePath = path.resolve(argv[++i] ?? '');
    } else if (arg === '--output') {
      outputPath = path.resolve(argv[++i] ?? '');
    } else {
      throw new Error(`Unknown benchmark option: ${arg}`);
    }
  }

  return {
    featureCount,
    iterations,
    maxWorkers,
    compare,
    updateBaseline,
    baselinePath,
    outputPath,
  };
}

function logStderr(message: string): void {
  process.stderr.write(`${message}\n`);
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  logStderr(
    `[arc-02] Running benchmarks (features=${flags.featureCount ?? 40}, iterations=${flags.iterations ?? 3})...`
  );

  const execution = await runBenchmarkSuite({
    featureCount: flags.featureCount,
    iterations: flags.iterations,
    maxWorkers: flags.maxWorkers,
  });

  const hasBaseline = existsSync(flags.baselinePath);
  const baseline =
    flags.compare && hasBaseline
      ? await readBenchmarkBaseline(flags.baselinePath)
      : undefined;

  if (flags.compare && !baseline) {
    throw new Error(
      `Baseline file not found at ${flags.baselinePath}. Run "pnpm benchmark:update-baseline" first.`
    );
  }

  const parity = verifyBenchmarkParity(execution, baseline?.parity);
  const relative = evaluateRelativeInvariants(execution.report);
  const comparison = baseline
    ? compareAgainstBaseline(execution.report, baseline)
    : undefined;

  if (flags.updateBaseline) {
    if (!parity.passed) {
      throw new Error(
        `Refusing to update baseline because parity checks failed:\n${parity.failures.join('\n')}`
      );
    }
    const snapshot = buildBaselineSnapshot(execution.report, parity.digests);
    await writeBenchmarkBaseline(snapshot, flags.baselinePath);
    logStderr(`[arc-02] Updated baseline snapshot at ${flags.baselinePath}`);
  }

  const payload: BenchmarkCliPayload = {
    report: execution.report,
    parity,
    relative,
    ...(comparison ? { comparison } : {}),
  };

  const jsonOutput = `${JSON.stringify(payload, null, 2)}\n`;
  if (flags.outputPath) {
    await fs.mkdir(path.dirname(flags.outputPath), { recursive: true });
    await fs.writeFile(flags.outputPath, jsonOutput, 'utf8');
  }
  process.stdout.write(jsonOutput);

  if (comparison) {
    logStderr(formatComparisonSummary(comparison));
  } else {
    logStderr(
      `[arc-02] Relative ratios: warm/cold=${relative.warmToColdRatio}x, incremental/cold=${relative.incrementalToColdRatio}x`
    );
  }

  if (!parity.passed) {
    logStderr(`[arc-02] Parity failures:\n  - ${parity.failures.join('\n  - ')}`);
    process.exitCode = 1;
    return;
  }

  if (comparison && !comparison.passed) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  logStderr(`[arc-02] Benchmark runner error: ${message}`);
  process.exitCode = 1;
});
