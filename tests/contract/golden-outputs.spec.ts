/**
 * @fileoverview Golden characterization tests locking built-in rules, diagnostics, JSON, SARIF, and HTML outputs.
 */
import { describe, expect, it } from 'vitest';
import { runNgCompassCli } from './harness/cli-runner.js';
import { expectMatchesGolden } from './harness/golden-store.js';
import { extractHtmlReportPayload } from './harness/html-normalizer.js';
import {
  extractNormalizedDiagnostics,
  normalizeJsonReport,
  normalizeSarifReport,
  parseRulesListOutput,
} from './harness/normalizer.js';
import {
  createEmptySandbox,
  createWorkspaceSandbox,
  readWorkspaceFile,
} from './harness/workspace-sandbox.js';

const BUILTIN_PRESETS = [
  'recommended',
  'strict',
  'all',
  'performance',
  'reactivity',
] as const;

const GOLDEN_TIMEOUT_MS = 120_000;

describe('ARC-01 Golden Characterization Suite', () => {
  it('locks the built-in rule catalog, severities, categories, ordering, and presets via CLI', async () => {
    const sandbox = await createEmptySandbox('rules-catalog');
    try {
      const allRun = await runNgCompassCli(['rules'], { cwd: sandbox.dir });
      expect(allRun.exitCode).toBe(0);
      const rules = parseRulesListOutput(allRun.stdout);
      expect(rules.length).toBeGreaterThanOrEqual(47);

      const presets: Record<string, readonly string[]> = {};
      for (const preset of BUILTIN_PRESETS) {
        const presetRun = await runNgCompassCli(['rules', '--preset', preset], {
          cwd: sandbox.dir,
        });
        expect(presetRun.exitCode).toBe(0);
        presets[preset] = parseRulesListOutput(presetRun.stdout).map(
          (entry) => entry.ruleId
        );
      }

      await expectMatchesGolden('rule-catalog', {
        totalRules: rules.length,
        rules,
        presets,
      });
    } finally {
      await sandbox.cleanup();
    }
  }, GOLDEN_TIMEOUT_MS);

  it('locks normalized diagnostics and JSON output for standalone-app', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      const jsonRun = await runNgCompassCli(
        ['analyze', '--format', 'json', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(jsonRun.exitCode).toBe(1);
      const normalizedJson = normalizeJsonReport(
        JSON.parse(jsonRun.stdout) as unknown,
        sandbox.dir
      );
      const diagnostics = extractNormalizedDiagnostics(normalizedJson);

      expect(diagnostics.length).toBeGreaterThan(0);
      await expectMatchesGolden('standalone-app.report', normalizedJson);
      await expectMatchesGolden('standalone-app.diagnostics', diagnostics);
    } finally {
      await sandbox.cleanup();
    }
  }, GOLDEN_TIMEOUT_MS);

  it('locks SARIF 2.1.0 output for standalone-app', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      const sarifRun = await runNgCompassCli(
        ['analyze', '--format', 'sarif', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(sarifRun.exitCode).toBe(1);
      const normalizedSarif = normalizeSarifReport(
        JSON.parse(sarifRun.stdout) as unknown,
        sandbox.dir
      );
      expect(normalizedSarif.version).toBe('2.1.0');
      await expectMatchesGolden('standalone-app.sarif', normalizedSarif);
    } finally {
      await sandbox.cleanup();
    }
  }, GOLDEN_TIMEOUT_MS);

  it('locks HTML report data payload for standalone-app', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      const htmlRun = await runNgCompassCli(
        [
          'analyze',
          '--format',
          'html',
          '--output',
          'report.html',
          '--force',
          '--max-workers',
          '1',
        ],
        { cwd: sandbox.dir }
      );
      expect(htmlRun.exitCode).toBe(1);
      const htmlContent = await readWorkspaceFile(sandbox.dir, 'report.html');
      const htmlPayload = extractHtmlReportPayload(htmlContent, sandbox.dir);
      expect(htmlPayload.statusLabel).toBe('FAILED');
      expect(htmlPayload.files.length).toBeGreaterThan(0);
      await expectMatchesGolden('standalone-app.html-payload', htmlPayload);
    } finally {
      await sandbox.cleanup();
    }
  }, GOLDEN_TIMEOUT_MS);

  it('locks normalized diagnostics and JSON output for ngmodule-app', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const jsonRun = await runNgCompassCli(
        ['analyze', '--format', 'json', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      const normalizedJson = normalizeJsonReport(
        JSON.parse(jsonRun.stdout) as unknown,
        sandbox.dir
      );
      const diagnostics = extractNormalizedDiagnostics(normalizedJson);

      expect(diagnostics.length).toBeGreaterThan(0);
      await expectMatchesGolden('ngmodule-app.report', normalizedJson);
      await expectMatchesGolden('ngmodule-app.diagnostics', diagnostics);
    } finally {
      await sandbox.cleanup();
    }
  }, GOLDEN_TIMEOUT_MS);

  it('locks SARIF 2.1.0 output for ngmodule-app', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const sarifRun = await runNgCompassCli(
        ['analyze', '--format', 'sarif', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(sarifRun.exitCode).toBe(1);
      const normalizedSarif = normalizeSarifReport(
        JSON.parse(sarifRun.stdout) as unknown,
        sandbox.dir
      );
      await expectMatchesGolden('ngmodule-app.sarif', normalizedSarif);
    } finally {
      await sandbox.cleanup();
    }
  }, GOLDEN_TIMEOUT_MS);

  it('locks zero-violation golden output for clean-app', async () => {
    const sandbox = await createWorkspaceSandbox('clean-app');
    try {
      const jsonRun = await runNgCompassCli(
        ['analyze', '--format', 'json', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(jsonRun.exitCode).toBe(0);
      const normalizedJson = normalizeJsonReport(
        JSON.parse(jsonRun.stdout) as unknown,
        sandbox.dir
      );
      expect(normalizedJson.summary.totalViolations).toBe(0);
      expect(normalizedJson.results).toEqual([]);
      await expectMatchesGolden('clean-app.report', normalizedJson);
    } finally {
      await sandbox.cleanup();
    }
  }, GOLDEN_TIMEOUT_MS);
});
