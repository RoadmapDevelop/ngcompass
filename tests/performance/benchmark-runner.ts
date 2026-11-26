/**
 * @fileoverview Scenario execution and telemetry runner for ARC-02 benchmarks.
 *
 * Executes cold syntax-only, warm cached, incremental single-file change, and
 * type-aware CLI runs against a deterministic corpus and records wall-clock
 * duration and peak RSS/heap memory metrics.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_BENCHMARK_FEATURE_COUNT,
  createBenchmarkCorpus,
  type BenchmarkCorpus,
} from './corpus-generator.js';
import {
  runProbedCli,
  type MemoryMetrics,
  type ProbeInvocationResult,
} from './probed-cli.js';

export type { MemoryMetrics } from './probed-cli.js';

const DEFAULT_TIMEOUT_MS = 180_000;
const DEFAULT_ITERATIONS = 3;

export type BenchmarkScenarioName =
  | 'cold-syntax'
  | 'warm-cached'
  | 'incremental-single-file'
  | 'type-aware';

export interface DurationSummary {
  readonly medianMs: number;
  readonly minMs: number;
  readonly maxMs: number;
  readonly samplesMs: readonly number[];
}

export interface ScenarioTelemetry {
  readonly name: BenchmarkScenarioName;
  readonly iterations: number;
  readonly duration: DurationSummary;
  readonly memory: MemoryMetrics;
  readonly exitCode: number;
}

export interface BenchmarkEnvironment {
  readonly nodeVersion: string;
  readonly platform: NodeJS.Platform;
  readonly arch: string;
  readonly cpuModel: string;
  readonly cpuCount: number;
  readonly totalMemoryBytes: number;
}

export interface BenchmarkReport {
  readonly schemaVersion: 1;
  readonly timestamp: string;
  readonly environment: BenchmarkEnvironment;
  readonly corpus: {
    readonly featureCount: number;
    readonly totalSourceFiles: number;
    readonly incrementalTargetFile: string;
  };
  readonly scenarios: Readonly<Record<BenchmarkScenarioName, ScenarioTelemetry>>;
}

export interface BenchmarkExecutionOutput {
  readonly report: BenchmarkReport;
  readonly workspaceDir: string;
  readonly rawOutputs: Readonly<Record<BenchmarkScenarioName, string>>;
}

export interface BenchmarkRunnerOptions {
  readonly featureCount?: number;
  readonly iterations?: number;
  readonly maxWorkers?: number;
  readonly timeoutMs?: number;
}

function collectEnvironment(): BenchmarkEnvironment {
  const cpus = os.cpus();
  return {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    cpuModel: cpus[0]?.model ?? 'unknown',
    cpuCount: cpus.length,
    totalMemoryBytes: os.totalmem(),
  };
}

function computeMedian(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? 0;
  }
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

function summarizeSamples(
  name: BenchmarkScenarioName,
  samples: readonly ProbeInvocationResult[]
): { telemetry: ScenarioTelemetry; lastStdout: string } {
  const durations = samples.map((s) => roundMs(s.durationMs));
  const lastSample = samples[samples.length - 1];

  return {
    telemetry: {
      name,
      iterations: samples.length,
      duration: {
        medianMs: roundMs(computeMedian(durations)),
        minMs: Math.min(...durations),
        maxMs: Math.max(...durations),
        samplesMs: durations,
      },
      memory: {
        peakRssBytes: Math.max(...samples.map((s) => s.memory.peakRssBytes)),
        peakHeapUsedBytes: Math.max(
          ...samples.map((s) => s.memory.peakHeapUsedBytes)
        ),
        peakHeapTotalBytes: Math.max(
          ...samples.map((s) => s.memory.peakHeapTotalBytes)
        ),
      },
      exitCode: lastSample?.exitCode ?? 1,
    },
    lastStdout: lastSample?.stdout ?? '',
  };
}

async function clearCacheDir(workspaceDir: string): Promise<void> {
  await fs.rm(path.join(workspaceDir, '.ngcompass-cache'), {
    recursive: true,
    force: true,
  });
}

function buildWorkerArgs(maxWorkers?: number): readonly string[] {
  return maxWorkers !== undefined ? ['--max-workers', String(maxWorkers)] : [];
}

async function executeAllScenarios(
  corpus: BenchmarkCorpus,
  iterations: number,
  timeoutMs: number,
  maxWorkers?: number
): Promise<{
  scenarios: Record<BenchmarkScenarioName, ScenarioTelemetry>;
  rawOutputs: Record<BenchmarkScenarioName, string>;
}> {
  const workerArgs = buildWorkerArgs(maxWorkers);
  const syntaxArgs = ['analyze', '--format', 'json', '--skip-type-check', ...workerArgs];
  const typeAwareArgs = ['analyze', '--format', 'json', '--force', ...workerArgs];

  const coldSamples: ProbeInvocationResult[] = [];
  for (let i = 0; i < iterations; i++) {
    await clearCacheDir(corpus.dir);
    coldSamples.push(await runProbedCli(syntaxArgs, corpus.dir, timeoutMs));
  }

  const warmSamples: ProbeInvocationResult[] = [];
  for (let i = 0; i < iterations; i++) {
    warmSamples.push(await runProbedCli(syntaxArgs, corpus.dir, timeoutMs));
  }

  const incrementalSamples: ProbeInvocationResult[] = [];
  for (let i = 0; i < iterations; i++) {
    await corpus.mutateIncrementalTarget('modified');
    incrementalSamples.push(await runProbedCli(syntaxArgs, corpus.dir, timeoutMs));
    await corpus.mutateIncrementalTarget('original');
    await runProbedCli(syntaxArgs, corpus.dir, timeoutMs);
  }

  const typeAwareSamples: ProbeInvocationResult[] = [];
  for (let i = 0; i < iterations; i++) {
    await clearCacheDir(corpus.dir);
    typeAwareSamples.push(await runProbedCli(typeAwareArgs, corpus.dir, timeoutMs));
  }

  const cold = summarizeSamples('cold-syntax', coldSamples);
  const warm = summarizeSamples('warm-cached', warmSamples);
  const incremental = summarizeSamples('incremental-single-file', incrementalSamples);
  const typeAware = summarizeSamples('type-aware', typeAwareSamples);

  return {
    scenarios: {
      'cold-syntax': cold.telemetry,
      'warm-cached': warm.telemetry,
      'incremental-single-file': incremental.telemetry,
      'type-aware': typeAware.telemetry,
    },
    rawOutputs: {
      'cold-syntax': cold.lastStdout,
      'warm-cached': warm.lastStdout,
      'incremental-single-file': incremental.lastStdout,
      'type-aware': typeAware.lastStdout,
    },
  };
}

/**
 * Generates an isolated benchmark corpus, runs all four ARC-02 scenarios, and
 * cleans up the temporary workspace automatically.
 */
export async function runBenchmarkSuite(
  options: BenchmarkRunnerOptions = {}
): Promise<BenchmarkExecutionOutput> {
  const iterations = options.iterations ?? DEFAULT_ITERATIONS;
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new Error(`iterations must be a positive integer, got ${iterations}`);
  }

  const corpus = await createBenchmarkCorpus({
    featureCount: options.featureCount ?? DEFAULT_BENCHMARK_FEATURE_COUNT,
  });
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    const { scenarios, rawOutputs } = await executeAllScenarios(
      corpus,
      iterations,
      timeoutMs,
      options.maxWorkers
    );

    const report: BenchmarkReport = {
      schemaVersion: 1,
      timestamp: new Date().toISOString(),
      environment: collectEnvironment(),
      corpus: {
        featureCount: corpus.featureCount,
        totalSourceFiles: corpus.totalSourceFiles,
        incrementalTargetFile: corpus.incrementalTargetFile,
      },
      scenarios,
    };

    return { report, workspaceDir: corpus.dir, rawOutputs };
  } finally {
    await corpus.cleanup();
  }
}
