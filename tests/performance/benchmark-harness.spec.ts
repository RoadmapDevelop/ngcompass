/**
 * @fileoverview Unit and end-to-end verification tests for the ARC-02 benchmark harness.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  runBenchmarkSuite,
  type BenchmarkReport,
  type ScenarioTelemetry,
} from './benchmark-runner.js';
import {
  buildBaselineSnapshot,
  compareAgainstBaseline,
  evaluateRelativeInvariants,
  formatComparisonSummary,
} from './comparator.js';
import { createBenchmarkCorpus } from './corpus-generator.js';
import {
  verifyBenchmarkParity,
  type ScenarioDiagnosticDigest,
} from './parity-checker.js';

function makeTelemetry(
  name: ScenarioTelemetry['name'],
  medianMs: number,
  peakRssBytes: number
): ScenarioTelemetry {
  return {
    name,
    iterations: 3,
    duration: { medianMs, minMs: medianMs, maxMs: medianMs, samplesMs: [medianMs] },
    memory: {
      peakRssBytes,
      peakHeapUsedBytes: Math.floor(peakRssBytes * 0.6),
      peakHeapTotalBytes: Math.floor(peakRssBytes * 0.8),
    },
    exitCode: 1,
  };
}

function makeReport(overrides: {
  coldMs: number;
  warmMs: number;
  incMs: number;
  typeAwareMs: number;
  rssBytes: number;
}): BenchmarkReport {
  return {
    schemaVersion: 1,
    timestamp: '2026-01-01T00:00:00.000Z',
    environment: {
      nodeVersion: 'v24.0.0',
      platform: 'linux',
      arch: 'x64',
      cpuModel: 'Test CPU',
      cpuCount: 8,
      totalMemoryBytes: 16 * 1024 * 1024 * 1024,
    },
    corpus: {
      featureCount: 40,
      totalSourceFiles: 161,
      incrementalTargetFile: 'src/features/feature-000/feature-000.component.ts',
    },
    scenarios: {
      'cold-syntax': makeTelemetry('cold-syntax', overrides.coldMs, overrides.rssBytes),
      'warm-cached': makeTelemetry('warm-cached', overrides.warmMs, overrides.rssBytes),
      'incremental-single-file': makeTelemetry(
        'incremental-single-file',
        overrides.incMs,
        overrides.rssBytes
      ),
      'type-aware': makeTelemetry('type-aware', overrides.typeAwareMs, overrides.rssBytes),
    },
  };
}

function makeEmptyDigests(): Record<
  ScenarioTelemetry['name'],
  ScenarioDiagnosticDigest
> {
  const make = (scenario: ScenarioTelemetry['name']): ScenarioDiagnosticDigest => ({
    scenario,
    totalViolations: 10,
    totalErrors: 2,
    totalWarnings: 8,
    parseErrorCount: 0,
    digestSha256: 'abc123',
  });
  return {
    'cold-syntax': make('cold-syntax'),
    'warm-cached': make('warm-cached'),
    'incremental-single-file': make('incremental-single-file'),
    'type-aware': make('type-aware'),
  };
}

describe('ARC-02 Benchmark Corpus Generator', () => {
  it('generates deterministic source files and toggles the incremental target', async () => {
    const corpus = await createBenchmarkCorpus({ featureCount: 4 });
    try {
      expect(corpus.featureCount).toBe(4);
      expect(corpus.totalSourceFiles).toBe(17);

      const targetPath = path.join(corpus.dir, corpus.incrementalTargetFile);
      const original = await fs.readFile(targetPath, 'utf8');
      expect(original).toContain('formatLabel');
      expect(original).not.toContain('document.getElementById');

      await corpus.mutateIncrementalTarget('modified');
      const modified = await fs.readFile(targetPath, 'utf8');
      expect(modified).toContain('document.getElementById');

      await corpus.mutateIncrementalTarget('original');
      expect(await fs.readFile(targetPath, 'utf8')).toBe(original);
    } finally {
      await corpus.cleanup();
    }
  });
});

describe('ARC-02 Benchmark Comparator', () => {
  it('passes relative invariants when warm and incremental runs beat cold', () => {
    const report = makeReport({
      coldMs: 1000,
      warmMs: 400,
      incMs: 550,
      typeAwareMs: 1800,
      rssBytes: 120 * 1024 * 1024,
    });
    const relative = evaluateRelativeInvariants(report);
    expect(relative.passed).toBe(true);
    expect(relative.warmToColdRatio).toBe(0.4);
    expect(relative.incrementalToColdRatio).toBe(0.55);
  });

  it('flags duration and peak RSS regressions above threshold and jitter floor', () => {
    const baseReport = makeReport({
      coldMs: 1000,
      warmMs: 400,
      incMs: 500,
      typeAwareMs: 1800,
      rssBytes: 100 * 1024 * 1024,
    });
    const baseline = buildBaselineSnapshot(baseReport, makeEmptyDigests());

    const regressed = makeReport({
      coldMs: 1500,
      warmMs: 420,
      incMs: 520,
      typeAwareMs: 1850,
      rssBytes: 150 * 1024 * 1024,
    });

    const comparison = compareAgainstBaseline(regressed, baseline);
    expect(comparison.passed).toBe(false);
    expect(comparison.scenarios['cold-syntax'].regressed).toBe(true);
    expect(comparison.regressions.length).toBeGreaterThanOrEqual(2);
    expect(formatComparisonSummary(comparison)).toContain('[REGRESSED]');
  });
});

describe('ARC-02 End-to-End Benchmark Harness Smoke', () => {
  it('runs all four scenarios with telemetry and verified diagnostic parity', async () => {
    const execution = await runBenchmarkSuite({
      featureCount: 8,
      iterations: 1,
      maxWorkers: 1,
    });

    expect(execution.report.schemaVersion).toBe(1);
    expect(execution.report.corpus.totalSourceFiles).toBe(33);

    for (const telemetry of Object.values(execution.report.scenarios)) {
      expect(telemetry.duration.medianMs).toBeGreaterThan(0);
      expect(telemetry.memory.peakRssBytes).toBeGreaterThan(0);
      expect(telemetry.memory.peakHeapUsedBytes).toBeGreaterThan(0);
    }

    const parity = verifyBenchmarkParity(execution);
    expect(parity.failures).toEqual([]);
    expect(parity.passed).toBe(true);
  }, 180_000);
});
