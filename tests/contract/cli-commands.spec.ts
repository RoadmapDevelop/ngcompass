/**
 * @fileoverview CLI contract tests for baseline, cache, circular, complexity, config, graph, init, rules, and visualize commands.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runNgCompassCli } from './harness/cli-runner.js';
import { parseRulesListOutput } from './harness/normalizer.js';
import {
  createEmptySandbox,
  createWorkspaceSandbox,
} from './harness/workspace-sandbox.js';

describe('ARC-01 CLI Non-Analyze Command Contracts', () => {
  it('baseline: supports create, duplicate guard, show, update, and prune', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const created = await runNgCompassCli(
        ['baseline', 'create', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(created.exitCode).toBe(0);

      const duplicate = await runNgCompassCli(
        ['baseline', 'create', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(duplicate.exitCode).toBe(1);

      const shown = await runNgCompassCli(['baseline', 'show'], {
        cwd: sandbox.dir,
      });
      expect(shown.exitCode).toBe(0);

      const updated = await runNgCompassCli(
        ['baseline', 'update', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(updated.exitCode).toBe(0);

      const pruned = await runNgCompassCli(
        ['baseline', 'prune', '--max-workers', '1'],
        { cwd: sandbox.dir }
      );
      expect(pruned.exitCode).toBe(0);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('cache: supports path, info, clear, and rejects invalid clear type', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      const pathRes = await runNgCompassCli(['cache', 'path'], {
        cwd: sandbox.dir,
      });
      expect(pathRes.exitCode).toBe(0);
      expect(pathRes.stdout.trim()).toContain('.ngcompass-cache');

      const infoRes = await runNgCompassCli(['cache', 'info'], {
        cwd: sandbox.dir,
      });
      expect(infoRes.exitCode).toBe(0);

      const clearRes = await runNgCompassCli(
        ['cache', 'clear', '--type', 'all'],
        { cwd: sandbox.dir }
      );
      expect(clearRes.exitCode).toBe(0);

      const invalidRes = await runNgCompassCli(
        ['cache', 'clear', '--type', 'bogus'],
        { cwd: sandbox.dir }
      );
      expect(invalidRes.exitCode).toBe(1);
      expect(invalidRes.stderr).toContain('Invalid cache type');
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('circular: detects cycles via --format json and validates --depth', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const res = await runNgCompassCli(
        ['circular', '--format', 'json', '--force'],
        { cwd: sandbox.dir }
      );
      const parsed = JSON.parse(res.stdout) as {
        cycles?: readonly unknown[];
      };
      expect(Array.isArray(parsed.cycles)).toBe(true);
      expect(parsed.cycles?.length ?? 0).toBeGreaterThan(0);

      const badDepth = await runNgCompassCli(['circular', '--depth', '-1'], {
        cwd: sandbox.dir,
      });
      expect(badDepth.exitCode).toBe(1);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('complexity: emits structured JSON via --stdout and validates --min', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const res = await runNgCompassCli(
        ['complexity', '--stdout', '--force'],
        { cwd: sandbox.dir }
      );
      expect(res.exitCode).toBe(0);
      const parsed = JSON.parse(res.stdout) as {
        sortedBy: string;
        summary: { fileCount: number; functionCount: number };
        files: readonly unknown[];
      };
      expect(parsed.sortedBy).toBe('cognitive');
      expect(parsed.summary.fileCount).toBeGreaterThan(0);
      expect(parsed.summary.functionCount).toBeGreaterThan(0);
      expect(Array.isArray(parsed.files)).toBe(true);

      const badMin = await runNgCompassCli(['complexity', '--min', '-1'], {
        cwd: sandbox.dir,
      });
      expect(badMin.exitCode).toBe(1);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('graph: exports dependency graph JSON via --stdout and validates --depth', async () => {
    const sandbox = await createWorkspaceSandbox('ngmodule-app');
    try {
      const res = await runNgCompassCli(['graph', '--stdout', '--force'], {
        cwd: sandbox.dir,
      });
      expect(res.exitCode).toBe(0);
      const parsed = JSON.parse(res.stdout) as {
        nodes?: readonly unknown[];
        edges?: readonly unknown[];
      };
      expect(Array.isArray(parsed.nodes)).toBe(true);
      expect(Array.isArray(parsed.edges)).toBe(true);
      expect((parsed.edges?.length ?? 0) > 0).toBe(true);

      const badDepth = await runNgCompassCli(['graph', '--depth', '-1'], {
        cwd: sandbox.dir,
      });
      expect(badDepth.exitCode).toBe(1);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('visualize: emits unit JSON via --stdout and fails for missing file', async () => {
    const sandbox = await createWorkspaceSandbox('standalone-app');
    try {
      const res = await runNgCompassCli(
        ['visualize', 'src/app/dashboard.component.ts', '--stdout'],
        { cwd: sandbox.dir }
      );
      expect(res.exitCode).toBe(0);
      const parsed = JSON.parse(res.stdout) as Record<string, unknown>;
      expect(parsed).toBeTypeOf('object');
      expect(JSON.stringify(parsed)).toContain('dashboard.component');

      const missing = await runNgCompassCli(
        ['visualize', 'src/app/missing.component.ts', '--stdout'],
        { cwd: sandbox.dir }
      );
      expect(missing.exitCode).toBe(1);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('config: validates config health for valid and invalid workspaces', async () => {
    const validBox = await createWorkspaceSandbox('standalone-app');
    const invalidBox = await createWorkspaceSandbox('invalid-config-app');
    try {
      const okRes = await runNgCompassCli(['config', 'health'], {
        cwd: validBox.dir,
      });
      expect(okRes.exitCode).toBe(0);

      const failRes = await runNgCompassCli(['config', 'health'], {
        cwd: invalidBox.dir,
      });
      expect(failRes.exitCode).toBe(1);
    } finally {
      await validBox.cleanup();
      await invalidBox.cleanup();
    }
  }, 60_000);

  it('init: initializes starter config and handles existing config gracefully', async () => {
    const sandbox = await createEmptySandbox('init');
    try {
      const first = await runNgCompassCli(['init', '--cwd', sandbox.dir], {
        cwd: sandbox.dir,
      });
      expect(first.exitCode).toBe(0);
      const created = await fs.readFile(
        path.join(sandbox.dir, 'ngcompass.config.ts'),
        'utf8'
      );
      expect(created).toContain('defineConfig');

      const second = await runNgCompassCli(['init', '--cwd', sandbox.dir], {
        cwd: sandbox.dir,
      });
      expect(second.exitCode).toBe(0);

      const forced = await runNgCompassCli(
        ['init', '--cwd', sandbox.dir, '--force'],
        { cwd: sandbox.dir }
      );
      expect(forced.exitCode).toBe(0);
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);

  it('rules: lists rules, inspects a single rule, and rejects unknown rule or preset', async () => {
    const sandbox = await createEmptySandbox('rules');
    try {
      const list = await runNgCompassCli(['rules'], { cwd: sandbox.dir });
      expect(list.exitCode).toBe(0);
      expect(parseRulesListOutput(list.stdout).length).toBeGreaterThanOrEqual(
        47
      );

      const single = await runNgCompassCli(
        ['rules', 'prefer-on-push-component-change-detection'],
        { cwd: sandbox.dir }
      );
      expect(single.exitCode).toBe(0);
      expect(single.stdout).toContain(
        'prefer-on-push-component-change-detection'
      );

      const badRule = await runNgCompassCli(['rules', 'does-not-exist'], {
        cwd: sandbox.dir,
      });
      expect(badRule.exitCode).toBe(1);
      expect(badRule.stderr).toContain('not found');

      const badPreset = await runNgCompassCli(
        ['rules', '--preset', 'unknown-preset'],
        { cwd: sandbox.dir }
      );
      expect(badPreset.exitCode).toBe(1);
      expect(badPreset.stderr).toContain('Unknown preset');
    } finally {
      await sandbox.cleanup();
    }
  }, 120_000);
});
