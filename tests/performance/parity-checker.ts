/**
 * @fileoverview Diagnostic count and fingerprint parity verification for ARC-02 benchmarks.
 *
 * Ensures performance benchmarks never trade correctness for speed by checking:
 *  1. Cold and warm cached runs emit identical ordered diagnostic fingerprints.
 *  2. Incremental single-file edits alter diagnostics only for the edited file.
 *  3. Type-aware runs produce zero parse errors and never drop syntax diagnostics.
 *  4. Optional comparison against recorded baseline diagnostic digests.
 */
import crypto from 'node:crypto';
import {
  extractNormalizedDiagnostics,
  normalizeJsonReport,
  type NormalizedDiagnostic,
  type NormalizedJsonReport,
} from '../contract/harness/normalizer.js';
import type {
  BenchmarkExecutionOutput,
  BenchmarkScenarioName,
} from './benchmark-runner.js';

const SCENARIO_ORDER: readonly BenchmarkScenarioName[] = [
  'cold-syntax',
  'warm-cached',
  'incremental-single-file',
  'type-aware',
];

export interface ScenarioDiagnosticDigest {
  readonly scenario: BenchmarkScenarioName;
  readonly totalViolations: number;
  readonly totalErrors: number;
  readonly totalWarnings: number;
  readonly parseErrorCount: number;
  readonly digestSha256: string;
}

export interface ParityVerificationResult {
  readonly passed: boolean;
  readonly failures: readonly string[];
  readonly digests: Readonly<
    Record<BenchmarkScenarioName, ScenarioDiagnosticDigest>
  >;
}

interface ParsedScenarioOutput {
  readonly report: NormalizedJsonReport;
  readonly diagnostics: readonly NormalizedDiagnostic[];
  readonly digest: ScenarioDiagnosticDigest;
}

function hashFingerprints(
  diagnostics: readonly NormalizedDiagnostic[]
): string {
  const payload = diagnostics.map((entry) => entry.fingerprint).join('\n');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function parseScenarioOutput(
  scenario: BenchmarkScenarioName,
  rawStdout: string,
  workspaceDir: string
): ParsedScenarioOutput {
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawStdout) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Scenario "${scenario}" did not emit valid JSON on stdout: ${detail}`
    );
  }

  const report = normalizeJsonReport(rawJson, workspaceDir);
  const diagnostics = extractNormalizedDiagnostics(report);
  const digest: ScenarioDiagnosticDigest = {
    scenario,
    totalViolations: diagnostics.length,
    totalErrors: report.summary.totalErrors,
    totalWarnings: report.summary.totalWarnings,
    parseErrorCount: report.summary.parseErrorCount,
    digestSha256: hashFingerprints(diagnostics),
  };

  return { report, diagnostics, digest };
}

function checkColdWarmParity(
  cold: ParsedScenarioOutput,
  warm: ParsedScenarioOutput,
  failures: string[]
): void {
  if (cold.digest.totalViolations !== warm.digest.totalViolations) {
    failures.push(
      `cold-syntax (${cold.digest.totalViolations}) vs warm-cached (${warm.digest.totalViolations}) violation count mismatch`
    );
  }
  if (cold.digest.digestSha256 !== warm.digest.digestSha256) {
    failures.push(
      `cold-syntax (${cold.digest.digestSha256.slice(0, 12)}) vs warm-cached (${warm.digest.digestSha256.slice(0, 12)}) fingerprint digest mismatch`
    );
  }
}

function checkIncrementalParity(
  cold: ParsedScenarioOutput,
  incremental: ParsedScenarioOutput,
  targetFile: string,
  failures: string[]
): void {
  const coldUnchanged = cold.diagnostics.filter((d) => d.file !== targetFile);
  const incUnchanged = incremental.diagnostics.filter(
    (d) => d.file !== targetFile
  );

  if (hashFingerprints(coldUnchanged) !== hashFingerprints(incUnchanged)) {
    failures.push(
      `incremental-single-file altered diagnostics outside target file "${targetFile}"`
    );
  }

  const coldTargetCount = cold.diagnostics.filter(
    (d) => d.file === targetFile
  ).length;
  const incTargetCount = incremental.diagnostics.filter(
    (d) => d.file === targetFile
  ).length;

  if (incTargetCount <= coldTargetCount) {
    failures.push(
      `incremental-single-file expected new diagnostics on "${targetFile}" (before=${coldTargetCount}, after=${incTargetCount})`
    );
  }
}

function checkTypeAwareParity(
  cold: ParsedScenarioOutput,
  typeAware: ParsedScenarioOutput,
  failures: string[]
): void {
  if (typeAware.digest.totalViolations < cold.digest.totalViolations) {
    failures.push(
      `type-aware (${typeAware.digest.totalViolations}) reported fewer diagnostics than cold-syntax (${cold.digest.totalViolations})`
    );
  }
}

function checkExpectedDigests(
  actual: Readonly<Record<BenchmarkScenarioName, ScenarioDiagnosticDigest>>,
  expected: Readonly<Record<BenchmarkScenarioName, ScenarioDiagnosticDigest>>,
  failures: string[]
): void {
  for (const name of SCENARIO_ORDER) {
    const got = actual[name];
    const want = expected[name];
    if (got.totalViolations !== want.totalViolations) {
      failures.push(
        `Baseline parity mismatch for "${name}": expected ${want.totalViolations} violations, got ${got.totalViolations}`
      );
    }
    if (got.digestSha256 !== want.digestSha256) {
      failures.push(
        `Baseline fingerprint digest mismatch for "${name}": expected ${want.digestSha256.slice(0, 12)}, got ${got.digestSha256.slice(0, 12)}`
      );
    }
  }
}

/**
 * Verifies diagnostic counts and deterministic fingerprints across all four
 * benchmark scenarios, optionally comparing against a recorded baseline digest map.
 */
export function verifyBenchmarkParity(
  execution: BenchmarkExecutionOutput,
  expectedDigests?: Readonly<
    Record<BenchmarkScenarioName, ScenarioDiagnosticDigest>
  >
): ParityVerificationResult {
  const parsed = {} as Record<BenchmarkScenarioName, ParsedScenarioOutput>;
  const failures: string[] = [];

  for (const name of SCENARIO_ORDER) {
    parsed[name] = parseScenarioOutput(
      name,
      execution.rawOutputs[name],
      execution.workspaceDir
    );
    if (parsed[name].digest.parseErrorCount > 0) {
      failures.push(
        `Scenario "${name}" encountered ${parsed[name].digest.parseErrorCount} parse errors`
      );
    }
    if (parsed[name].digest.totalViolations === 0) {
      failures.push(
        `Scenario "${name}" produced 0 diagnostics; benchmark corpus must exercise rules`
      );
    }
  }

  checkColdWarmParity(parsed['cold-syntax'], parsed['warm-cached'], failures);
  checkIncrementalParity(
    parsed['cold-syntax'],
    parsed['incremental-single-file'],
    execution.report.corpus.incrementalTargetFile,
    failures
  );
  checkTypeAwareParity(parsed['cold-syntax'], parsed['type-aware'], failures);

  const digests: Record<BenchmarkScenarioName, ScenarioDiagnosticDigest> = {
    'cold-syntax': parsed['cold-syntax'].digest,
    'warm-cached': parsed['warm-cached'].digest,
    'incremental-single-file': parsed['incremental-single-file'].digest,
    'type-aware': parsed['type-aware'].digest,
  };

  if (expectedDigests) {
    checkExpectedDigests(digests, expectedDigests, failures);
  }

  return {
    passed: failures.length === 0,
    failures,
    digests,
  };
}
