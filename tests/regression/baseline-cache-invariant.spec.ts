/**
 * @fileoverview Regression tests locking the invariant that applyBaseline runs strictly post-cache.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runNgCompassCli } from '../contract/harness/cli-runner.js';
import {
  extractNormalizedDiagnostics,
  normalizeJsonReport,
} from '../contract/harness/normalizer.js';
import { createWorkspaceSandbox } from '../contract/harness/workspace-sandbox.js';

async function collectFilesRecursively(dir: string): Promise<string[]> {
  const results: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectFilesRecursively(fullPath)));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('ARC-01 Baseline-Never-Cached Invariant', () => {
  it('stores raw unsuppressed diagnostics in cache even when baseline suppresses violations', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      const referenceRun = await runNgCompassCli(
        [
          'analyze',
          '--no-baseline',
          '--format',
          'json',
          '--force',
          '--max-workers',
          '1',
        ],
        { cwd: sandbox.dir }
      );
      expect(referenceRun.exitCode).toBe(1);
      const expectedDiagnostics = extractNormalizedDiagnostics(
        normalizeJsonReport(
          JSON.parse(referenceRun.stdout) as unknown,
          sandbox.dir
        )
      );
      expect(expectedDiagnostics.length).toBeGreaterThan(1);

      const baselineCreate = await runNgCompassCli(
        ['baseline', 'create', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(baselineCreate.exitCode).toBe(0);

      const clearCache = await runNgCompassCli(
        ['cache', 'clear', '--type', 'all'],
        { cwd: sandbox.dir }
      );
      expect(clearCache.exitCode).toBe(0);

      const coldWithBaseline = await runNgCompassCli(
        ['analyze', '--baseline', '--format', 'json', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      const coldReport = normalizeJsonReport(
        JSON.parse(coldWithBaseline.stdout) as unknown,
        sandbox.dir
      );
      expect(coldReport.summary.totalViolations).toBeLessThan(
        expectedDiagnostics.length
      );

      const cacheDir = path.join(sandbox.dir, '.ngcompass-cache');
      const cacheFiles = await collectFilesRecursively(cacheDir);
      expect(cacheFiles.length).toBeGreaterThan(0);
      for (const cacheFile of cacheFiles) {
        const content = await fs.readFile(cacheFile, 'utf8');
        expect(content).not.toContain('suppressedByBaseline');
        expect(content).not.toContain('baseline.json');
      }

      const warmWithoutBaseline = await runNgCompassCli(
        ['analyze', '--no-baseline', '--format', 'json', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(warmWithoutBaseline.exitCode).toBe(1);
      const warmDiagnostics = extractNormalizedDiagnostics(
        normalizeJsonReport(
          JSON.parse(warmWithoutBaseline.stdout) as unknown,
          sandbox.dir
        )
      );
      expect(warmDiagnostics).toEqual(expectedDiagnostics);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('applies baseline suppression after reading a warm unsuppressed cache', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const coldRaw = await runNgCompassCli(
        ['analyze', '--no-baseline', '--format', 'json', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      const rawDiagnostics = extractNormalizedDiagnostics(
        normalizeJsonReport(JSON.parse(coldRaw.stdout) as unknown, sandbox.dir)
      );
      expect(rawDiagnostics.length).toBeGreaterThan(0);

      const baselineCreate = await runNgCompassCli(
        ['baseline', 'create', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(baselineCreate.exitCode).toBe(0);

      const warmWithBaseline = await runNgCompassCli(
        ['analyze', '--baseline', '--format', 'json', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(warmWithBaseline.exitCode).toBe(0);
      const suppressedReport = normalizeJsonReport(
        JSON.parse(warmWithBaseline.stdout) as unknown,
        sandbox.dir
      );
      expect(suppressedReport.summary.totalViolations).toBe(0);

      const warmStillRaw = await runNgCompassCli(
        ['analyze', '--no-baseline', '--format', 'json', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      const restoredDiagnostics = extractNormalizedDiagnostics(
        normalizeJsonReport(
          JSON.parse(warmStillRaw.stdout) as unknown,
          sandbox.dir
        )
      );
      expect(restoredDiagnostics).toEqual(rawDiagnostics);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);
});
