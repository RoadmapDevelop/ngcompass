/**
 * @fileoverview Baseline snapshot persistence and regression comparator for ARC-02.
 *
 * Evaluates both hardware-independent relative invariants (warm/incremental vs cold)
 * and optional baseline diffs using ratio + minimum-delta floors to avoid noisy
 * false positives across different machines.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BenchmarkReport,
  BenchmarkScenarioName,
} from './benchmark-runner.js';
import type { ScenarioDiagnosticDigest } from './parity-checker.js';

const PERF_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BASELINE_PATH = path.join(PERF_DIR, 'baseline.json');

const SCENARIO_ORDER: readonly BenchmarkScenarioName[] = [
  'cold-syntax',
  'warm-cached',
  'incremental-single-file',
  'type-aware',
];

export interface BenchmarkThresholds {
  /** Maximum allowed current/baseline median duration ratio (e.g. 1.25 = +25%). */
  readonly maxDurationRegressionRatio: number;
  /** Minimum absolute ms increase required before flagging a duration regression. */
  readonly minAbsoluteDurationDeltaMs: number;
  /** Maximum allowed current/baseline peak RSS ratio (e.g. 1.20 = +20%). */
  readonly maxMemoryRegressionRatio: number;
  /** Minimum absolute RSS byte increase required before flagging a memory regression. */
  readonly minAbsoluteMemoryDeltaBytes: number;
  /** Hardware-independent ratio ceiling for warm-cached vs cold-syntax duration. */
  readonly maxWarmToColdRatio: number;
  /** Hardware-independent ratio ceiling for incremental vs cold-syntax duration. */
  readonly maxIncrementalToColdRatio: number;
}

export const DEFAULT_BENCHMARK_THRESHOLDS: BenchmarkThresholds = {
  maxDurationRegressionRatio: 1.25,
  minAbsoluteDurationDeltaMs: 75,
  maxMemoryRegressionRatio: 1.2,
  minAbsoluteMemoryDeltaBytes: 16 * 1024 * 1024,
  maxWarmToColdRatio: 0.95,
  maxIncrementalToColdRatio: 1.0,
};

export interface BenchmarkBaseline {
  readonly schemaVersion: 1;
  readonly recordedAt: string;
  readonly environment: BenchmarkReport['environment'];
  readonly corpus: BenchmarkReport['corpus'];
  readonly scenarios: BenchmarkReport['scenarios'];
  readonly parity: Readonly<
    Record<BenchmarkScenarioName, ScenarioDiagnosticDigest>
  >;
  readonly thresholds: BenchmarkThresholds;
}

export interface ScenarioDiff {
  readonly scenario: BenchmarkScenarioName;
  readonly baselineMedianMs: number;
  readonly currentMedianMs: number;
  readonly durationDeltaMs: number;
  readonly durationRatio: number;
  readonly baselinePeakRssBytes: number;
  readonly currentPeakRssBytes: number;
  readonly rssDeltaBytes: number;
  readonly rssRatio: number;
  readonly regressed: boolean;
}

export interface RelativeInvariantResult {
  readonly warmToColdRatio: number;
  readonly incrementalToColdRatio: number;
  readonly passed: boolean;
  readonly failures: readonly string[];
}

export interface BenchmarkComparisonResult {
  readonly passed: boolean;
  readonly relative: RelativeInvariantResult;
  readonly regressions: readonly string[];
  readonly warnings: readonly string[];
  readonly scenarios: Readonly<Record<BenchmarkScenarioName, ScenarioDiff>>;
}

function roundRatio(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

function safeRatio(numerator: number, denominator: number): number {
  if (denominator <= 0) return numerator > 0 ? Number.POSITIVE_INFINITY : 1;
  return roundRatio(numerator / denominator);
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

/**
 * Checks hardware-independent performance ratios within a single benchmark run.
 */
export function evaluateRelativeInvariants(
  report: BenchmarkReport,
  thresholds: BenchmarkThresholds = DEFAULT_BENCHMARK_THRESHOLDS
): RelativeInvariantResult {
  const coldMs = report.scenarios['cold-syntax'].duration.medianMs;
  const warmMs = report.scenarios['warm-cached'].duration.medianMs;
  const incMs = report.scenarios['incremental-single-file'].duration.medianMs;

  const warmToColdRatio = safeRatio(warmMs, coldMs);
  const incrementalToColdRatio = safeRatio(incMs, coldMs);
  const failures: string[] = [];

  if (warmToColdRatio > thresholds.maxWarmToColdRatio) {
    failures.push(
      `warm-cached/cold-syntax ratio ${warmToColdRatio} exceeds ceiling ${thresholds.maxWarmToColdRatio} (${warmMs}ms vs ${coldMs}ms)`
    );
  }
  if (incrementalToColdRatio > thresholds.maxIncrementalToColdRatio) {
    failures.push(
      `incremental/cold-syntax ratio ${incrementalToColdRatio} exceeds ceiling ${thresholds.maxIncrementalToColdRatio} (${incMs}ms vs ${coldMs}ms)`
    );
  }

  return {
    warmToColdRatio,
    incrementalToColdRatio,
    passed: failures.length === 0,
    failures,
  };
}

/**
 * Compares a current benchmark report against a recorded baseline snapshot.
 */
export function compareAgainstBaseline(
  current: BenchmarkReport,
  baseline: BenchmarkBaseline,
  thresholds: BenchmarkThresholds = baseline.thresholds
): BenchmarkComparisonResult {
  const relative = evaluateRelativeInvariants(current, thresholds);
  const regressions: string[] = [...relative.failures];
  const warnings: string[] = [];

  if (current.corpus.featureCount !== baseline.corpus.featureCount) {
    warnings.push(
      `Corpus size differs (current=${current.corpus.featureCount}, baseline=${baseline.corpus.featureCount}); raw deltas may not be comparable.`
    );
  }
  if (
    current.environment.platform !== baseline.environment.platform ||
    current.environment.cpuModel !== baseline.environment.cpuModel
  ) {
    warnings.push(
      `Environment differs from baseline (${current.environment.platform}/${current.environment.cpuModel} vs ${baseline.environment.platform}/${baseline.environment.cpuModel}).`
    );
  }

  const scenarios = {} as Record<BenchmarkScenarioName, ScenarioDiff>;

  for (const name of SCENARIO_ORDER) {
    const base = baseline.scenarios[name];
    const curr = current.scenarios[name];
    const durationDeltaMs = roundMs(
      curr.duration.medianMs - base.duration.medianMs
    );
    const durationRatio = safeRatio(
      curr.duration.medianMs,
      base.duration.medianMs
    );
    const rssDeltaBytes = curr.memory.peakRssBytes - base.memory.peakRssBytes;
    const rssRatio = safeRatio(
      curr.memory.peakRssBytes,
      base.memory.peakRssBytes
    );

    const durationRegressed =
      durationRatio > thresholds.maxDurationRegressionRatio &&
      durationDeltaMs >= thresholds.minAbsoluteDurationDeltaMs;
    const memoryRegressed =
      rssRatio > thresholds.maxMemoryRegressionRatio &&
      rssDeltaBytes >= thresholds.minAbsoluteMemoryDeltaBytes;

    if (durationRegressed) {
      regressions.push(
        `${name} duration regressed: ${curr.duration.medianMs}ms vs ${base.duration.medianMs}ms (${durationRatio}x, +${durationDeltaMs}ms)`
      );
    }
    if (memoryRegressed) {
      regressions.push(
        `${name} peak RSS regressed: ${formatMb(curr.memory.peakRssBytes)} vs ${formatMb(base.memory.peakRssBytes)} (${rssRatio}x)`
      );
    }

    scenarios[name] = {
      scenario: name,
      baselineMedianMs: base.duration.medianMs,
      currentMedianMs: curr.duration.medianMs,
      durationDeltaMs,
      durationRatio,
      baselinePeakRssBytes: base.memory.peakRssBytes,
      currentPeakRssBytes: curr.memory.peakRssBytes,
      rssDeltaBytes,
      rssRatio,
      regressed: durationRegressed || memoryRegressed,
    };
  }

  return {
    passed: regressions.length === 0,
    relative,
    regressions,
    warnings,
    scenarios,
  };
}

/**
 * Formats a human-readable summary table for stderr reporting.
 */
export function formatComparisonSummary(
  comparison: BenchmarkComparisonResult
): string {
  const lines: string[] = [
    `Relative ratios: warm/cold=${comparison.relative.warmToColdRatio}x, incremental/cold=${comparison.relative.incrementalToColdRatio}x`,
  ];

  for (const name of SCENARIO_ORDER) {
    const diff = comparison.scenarios[name];
    const marker = diff.regressed ? 'REGRESSED' : 'OK';
    lines.push(
      `  [${marker}] ${name}: ${diff.currentMedianMs}ms (base ${diff.baselineMedianMs}ms, ${diff.durationRatio}x) | RSS ${formatMb(diff.currentPeakRssBytes)} (base ${formatMb(diff.baselinePeakRssBytes)}, ${diff.rssRatio}x)`
    );
  }

  for (const warning of comparison.warnings) {
    lines.push(`  WARN: ${warning}`);
  }
  for (const regression of comparison.regressions) {
    lines.push(`  FAIL: ${regression}`);
  }

  return lines.join('\n');
}

export function buildBaselineSnapshot(
  report: BenchmarkReport,
  parity: Readonly<Record<BenchmarkScenarioName, ScenarioDiagnosticDigest>>,
  thresholds: BenchmarkThresholds = DEFAULT_BENCHMARK_THRESHOLDS
): BenchmarkBaseline {
  return {
    schemaVersion: 1,
    recordedAt: report.timestamp,
    environment: report.environment,
    corpus: report.corpus,
    scenarios: report.scenarios,
    parity,
    thresholds,
  };
}

export async function readBenchmarkBaseline(
  filePath: string = DEFAULT_BASELINE_PATH
): Promise<BenchmarkBaseline> {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw) as BenchmarkBaseline;
}

export async function writeBenchmarkBaseline(
  baseline: BenchmarkBaseline,
  filePath: string = DEFAULT_BASELINE_PATH
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
}
