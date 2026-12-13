/**
 * @fileoverview CLI contract tests for the analyze command across clean, warning, error, baseline, and invalid-config runs.
 */
import { describe, expect, it } from 'vitest';
import { runNgCompassCli } from './harness/cli-runner.js';
import { normalizeJsonReport } from './harness/normalizer.js';
import {
  createWorkspaceSandbox,
  writeWorkspaceFile,
} from './harness/workspace-sandbox.js';

describe('ARC-01 CLI Analyze Command Contracts', () => {
  it('exits 0 with clean JSON on stdout for clean-app', async () => {
    const sandbox = await createWorkspaceSandbox('clean-app');
    try {
      const result = await runNgCompassCli(
        ['analyze', '--format', 'json', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(result.exitCode).toBe(0);
      const parsed = normalizeJsonReport(
        JSON.parse(result.stdout) as unknown,
        sandbox.dir
      );
      expect(parsed.summary.status).toBe('passed');
      expect(parsed.summary.totalViolations).toBe(0);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('exits 0 on warnings-only runs when failOnSeverity is error', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      await writeWorkspaceFile(
        sandbox.dir,
        'ngcompass.config.json',
        JSON.stringify(
          {
            include: ['src/**/*.ts'],
            failOnSeverity: 'error',
            maxWarnings: 10,
            cache: { enabled: false },
            rules: { 'no-document-access': 'warn' },
          },
          null,
          2
        )
      );

      const result = await runNgCompassCli(
        ['analyze', '--format', 'json', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(result.exitCode).toBe(0);
      const parsed = normalizeJsonReport(
        JSON.parse(result.stdout) as unknown,
        sandbox.dir
      );
      expect(parsed.summary.totalErrors).toBe(0);
      expect(parsed.summary.totalWarnings).toBe(1);
      expect(parsed.summary.status).toBe('passed-with-warnings');
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('exits 1 with valid JSON on stdout and keeps progress off stdout for error runs', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      const result = await runNgCompassCli(
        ['analyze', '--format', 'json', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(result.exitCode).toBe(1);
      expect(() => JSON.parse(result.stdout)).not.toThrow();
      const parsed = normalizeJsonReport(
        JSON.parse(result.stdout) as unknown,
        sandbox.dir
      );
      expect(parsed.summary.totalErrors).toBeGreaterThan(0);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('exits 0 when all findings are suppressed by baseline', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const createRes = await runNgCompassCli(
        ['baseline', 'create', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(createRes.exitCode).toBe(0);

      const runRes = await runNgCompassCli(
        [
          'analyze',
          '--baseline',
          '--format',
          'json',
          '--force',
          '--max-workers',
          '1',
        ],
        { cwd: sandbox.dir }
      );
      expect(runRes.exitCode).toBe(0);
      const parsed = normalizeJsonReport(
        JSON.parse(runRes.stdout) as unknown,
        sandbox.dir
      );
      expect(parsed.summary.totalViolations).toBe(0);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('exits 1 and reports error output for invalid configuration', async () => {
    const sandbox = await createWorkspaceSandbox('invalid-config-app');
    try {
      const result = await runNgCompassCli(
        ['analyze', '--format', 'json', '--force', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(result.exitCode).toBe(1);
      expect((result.stderr + result.stdout).length).toBeGreaterThan(0);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);
});
