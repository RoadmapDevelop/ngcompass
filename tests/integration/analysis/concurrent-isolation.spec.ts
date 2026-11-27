/**
 * @fileoverview ARC-15 Concurrent Dual-Analysis Isolation & Session Lifecycle Integration Tests.
 *
 * Verifies Epic 3's exit criterion:
 * Two (or more) concurrent analyses with different rule sets, severities, registries,
 * executors, sessions, and fixtures execute simultaneously in one Node process with
 * zero state leakage, deterministic results across repeated iterations, and clean
 * session disposal.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SOURCE_TEXT_CAPABILITY,
  defineCapability,
  defineRule,
  requireCapability,
  type AnalysisResult,
  type ArtifactProvider,
  type FrameworkAdapter,
  type NormalizedAnalyzerConfig,
  type RuleSeverity,
  type Workspace,
} from '../../../src/core/index.js';
import {
  createAnalysisContext,
  createAnalysisSession,
  createRuleExecutionAdapter,
  createRuleExecutor,
  executeBatchedTasks,
  runAnalysis,
  runKernelAnalysis,
} from '../../../src/analysis/index.js';
import { buildExecutionPlan, type Task } from '../../../src/analysis/planning/index.js';
import { defaultNodeFileSystemPort } from '../../../src/infrastructure/index.js';
import {
  createBuiltinRuleRegistry,
  getEnabledRules,
  resolveRules,
} from '../../../src/rules/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const STANDALONE_FIXTURE = path.join(
  REPO_ROOT,
  'tests/fixtures/characterization/standalone-app'
);

interface RunSpec {
  readonly rootDir: string;
  readonly files: readonly string[];
  readonly rules: Readonly<Record<string, 'error' | 'warn' | 'off'>>;
}

function makeConfig(
  rules: Readonly<Record<string, 'error' | 'warn' | 'off'>>
): NormalizedAnalyzerConfig {
  return {
    rootDir: '.',
    extends: [],
    rules: { ...rules },
    overrides: [],
    include: ['**/*.ts'],
    exclude: [],
    cache: { enabled: false },
    report: { format: 'json' },
  };
}

async function executeIsolatedRun(spec: RunSpec): Promise<{
  readonly result: AnalysisResult;
  readonly sessionDisposed: boolean;
}> {
  const registry = createBuiltinRuleRegistry();
  const resolved = await resolveRules(makeConfig(spec.rules), spec.rootDir, {
    registry,
  });
  if (!resolved.ok) {
    throw new Error(`Rule resolution failed: ${resolved.error.message}`);
  }

  const enabledRules = getEnabledRules(resolved.data.rules);
  const planResult = await buildExecutionPlan({
    files: [...spec.files],
    rules: enabledRules,
    rootDir: spec.rootDir,
    workerCount: 1,
    fs: defaultNodeFileSystemPort,
  });
  if (!planResult.ok) {
    throw new Error(`Plan build failed: ${planResult.error.message}`);
  }

  const adapter = createRuleExecutionAdapter(registry);
  const ruleExecutor = createRuleExecutor(
    adapter.executeBatchedRules,
    adapter.isRegisteredRule
  );
  const session = createAnalysisSession();
  const ephemeral = session.getOrCreateCache<string, number>('run-marker');
  ephemeral.set(spec.rootDir, spec.files.length);

  try {
    const analysis = await runAnalysis(planResult.data, {
      rootDir: spec.rootDir,
      files: [...spec.files],
      maxWorkers: 1,
      parallelThreshold: 10_000,
      skipTypeCheck: true,
      ruleExecutor,
      fileSystem: defaultNodeFileSystemPort,
      session,
    });
    if (!analysis.ok) {
      throw new Error(`Analysis failed: ${analysis.error.message}`);
    }
    return {
      result: analysis.data,
      sessionDisposed: false,
    };
  } finally {
    session.dispose();
    expect(ephemeral.size).toBe(0);
    expect(session.disposed).toBe(true);
  }
}

function collectRuleSeverities(
  result: AnalysisResult
): Map<string, Set<RuleSeverity>> {
  const byRule = new Map<string, Set<RuleSeverity>>();
  for (const ruleResult of result.results) {
    for (const failure of ruleResult.failures) {
      let severities = byRule.get(failure.ruleName);
      if (!severities) {
        severities = new Set<RuleSeverity>();
        byRule.set(failure.ruleName, severities);
      }
      severities.add(failure.severity);
    }
  }
  return byRule;
}

describe('ARC-15 Concurrent Dual-Analysis Isolation & Session Lifecycle', () => {
  it('runs concurrent analyses with different rule sets, severities, and fixtures with zero cross-leakage across repeated iterations', async () => {
    const secondFixtureDir = mkdtempSync(
      path.join(os.tmpdir(), 'ngcompass-arc15-fixture-b-')
    );
    const secondComponentPath = path.join(
      secondFixtureDir,
      'widget.component.ts'
    );
    writeFileSync(
      secondComponentPath,
      [
        "import { AfterViewInit, Component, ViewChild } from '@angular/core';",
        "@Component({ selector: 'app-widget', template: '<div #box></div>' })",
        'export class WidgetComponent implements AfterViewInit {',
        "  @ViewChild('box') boxRef: unknown;",
        '  ngAfterViewInit(): void {}',
        '}',
      ].join('\n'),
      'utf8'
    );

    const standaloneFiles = [
      'src/app/dashboard.component.ts',
      'src/app/dashboard.component.spec.ts',
    ];
    const secondFixtureFiles = ['widget.component.ts'];

    try {
      const iterations = 5;
      for (let i = 0; i < iterations; i++) {
        const [runA, runB, runC] = await Promise.all([
          executeIsolatedRun({
            rootDir: STANDALONE_FIXTURE,
            files: standaloneFiles,
            rules: {
              'spec-no-focused-test': 'error',
              'no-bypass-sanitization': 'warn',
            },
          }),
          executeIsolatedRun({
            rootDir: secondFixtureDir,
            files: secondFixtureFiles,
            rules: {
              'no-view-decorator': 'error',
              'no-ngafterviewinit': 'warn',
            },
          }),
          executeIsolatedRun({
            rootDir: STANDALONE_FIXTURE,
            files: standaloneFiles,
            rules: {
              'no-bypass-sanitization': 'error',
              'rxjs-no-nested-subscribe': 'warn',
            },
          }),
        ]);

        const severitiesA = collectRuleSeverities(runA.result);
        expect([...severitiesA.keys()].sort()).toEqual([
          'no-bypass-sanitization',
          'spec-no-focused-test',
        ]);
        expect([...(severitiesA.get('spec-no-focused-test') ?? [])]).toEqual([
          'error',
        ]);
        expect([...(severitiesA.get('no-bypass-sanitization') ?? [])]).toEqual([
          'warn',
        ]);
        for (const r of runA.result.results) {
          for (const f of r.failures) {
            expect(f.filePath).toContain('dashboard.component');
          }
        }

        const severitiesB = collectRuleSeverities(runB.result);
        expect([...severitiesB.keys()].sort()).toEqual([
          'no-ngafterviewinit',
          'no-view-decorator',
        ]);
        expect([...(severitiesB.get('no-view-decorator') ?? [])]).toEqual([
          'error',
        ]);
        expect([...(severitiesB.get('no-ngafterviewinit') ?? [])]).toEqual([
          'warn',
        ]);
        for (const r of runB.result.results) {
          for (const f of r.failures) {
            expect(f.filePath).toContain('widget.component');
          }
        }

        // Run C analyzed the SAME files as Run A concurrently with a different severity ('error' vs 'warn').
        const severitiesC = collectRuleSeverities(runC.result);
        expect([...severitiesC.keys()].sort()).toEqual([
          'no-bypass-sanitization',
          'rxjs-no-nested-subscribe',
        ]);
        expect([...(severitiesC.get('no-bypass-sanitization') ?? [])]).toEqual([
          'error',
        ]);
        expect([
          ...(severitiesC.get('rxjs-no-nested-subscribe') ?? []),
        ]).toEqual(['warn']);
      }
    } finally {
      rmSync(secondFixtureDir, { recursive: true, force: true });
    }
  });

  it('produces identical diagnostics across sequential runs on the same file path (no stale module cache)', async () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), 'ngcompass-arc15-'));
    const specFile = path.join(tempDir, 'sample.component.spec.ts');
    writeFileSync(
      specFile,
      [
        "describe('Sample', () => {",
        "  it('uses ngZone', () => {",
        '    const fixture = { ngZone: { run: (fn: () => void) => fn() } };',
        '    fixture.ngZone.run(() => {});',
        '  });',
        '});',
      ].join('\n'),
      'utf8'
    );

    try {
      const registry = createBuiltinRuleRegistry();
      const adapter = createRuleExecutionAdapter(registry);
      const ruleExecutor = createRuleExecutor(
        adapter.executeBatchedRules,
        adapter.isRegisteredRule
      );
      const task: Task = {
        taskId: 'no-ngzone-testing:sample',
        ruleName: 'no-ngzone-testing',
        filePath: specFile,
        severity: 'error',
        options: {},
        inputs: {
          typescript: {
            path: specFile,
            hash: 'sample-hash',
            needsAst: true,
          },
        },
        needsTypeChecker: false,
      };

      const counts: number[] = [];
      for (let i = 0; i < 5; i++) {
        const context = createAnalysisContext(tempDir, defaultNodeFileSystemPort);
        const results = await executeBatchedTasks(
          [task],
          context,
          undefined,
          ruleExecutor
        );
        const failures = results.flatMap((r) => r.failures);
        expect(failures.length).toBeGreaterThan(0);
        expect(failures.every((f) => f.ruleName === 'no-ngzone-testing')).toBe(
          true
        );
        counts.push(failures.length);
      }
      expect(new Set(counts).size).toBe(1);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('isolates concurrent runKernelAnalysis sessions and releases ephemeral caches on dispose', async () => {
    const TOKEN_CAP = defineCapability<{ readonly marker: string }>(
      'iso.marker',
      '1.0.0',
      'Per-project marker capability.'
    );

    const makeAdapter = (
      id: string,
      marker: string
    ): FrameworkAdapter<{ readonly id: string }> => ({
      id,
      displayName: id,
      capabilities: [TOKEN_CAP],
      detect: () => ({
        adapterId: id,
        detected: true,
        confidence: 'high',
        projects: [
          {
            projectId: `${id}-proj`,
            adapterId: id,
            root: 'src',
            configHash: `hash-${id}`,
          },
        ],
      }),
      loadProject: () => ({ id }),
      createArtifactProviders: (): readonly ArtifactProvider<unknown>[] => [
        {
          provides: TOKEN_CAP,
          scope: 'project',
          dependsOn: [],
          compute: () => ({ marker }),
        },
      ],
    });

    const makeWorkspace = (fileContent: string): Workspace => ({
      root: '/virtual',
      files: ['src/app.ts'],
      readFile: async () => fileContent,
      exists: async () => true,
    });

    const makeRule = (ruleId: string, severity: 'error' | 'warn') =>
      defineRule({
        id: ruleId,
        meta: {
          id: ruleId,
          description: `Checks ${ruleId}`,
          category: 'correctness',
          defaultSeverity: severity,
          tags: ['isolation'],
          analysisKind: 'syntax',
        },
        requirements: {
          capabilities: [
            requireCapability(SOURCE_TEXT_CAPABILITY),
            requireCapability(TOKEN_CAP),
          ],
        },
        create(ctx) {
          return {
            onFile() {
              const source = ctx.capabilities.require(SOURCE_TEXT_CAPABILITY);
              const cap = ctx.capabilities.require(TOKEN_CAP);
              if (source.content.includes(cap.marker)) {
                ctx.report({
                  message: `Found ${cap.marker}`,
                  location: { file: ctx.filePath, line: 1, column: 1 },
                });
              }
            },
          };
        },
      });

    const sessionA = createAnalysisSession({ id: 'kernel-a' });
    const sessionB = createAnalysisSession({ id: 'kernel-b' });

    const [outA, outB] = await Promise.all([
      runKernelAnalysis({
        workspace: makeWorkspace('const x = "ALPHA";'),
        adapter: makeAdapter('alpha', 'ALPHA'),
        rules: [makeRule('rule-alpha', 'error')],
        session: sessionA,
      }),
      runKernelAnalysis({
        workspace: makeWorkspace('const y = "BETA";'),
        adapter: makeAdapter('beta', 'BETA'),
        rules: [makeRule('rule-beta', 'warn')],
        session: sessionB,
      }),
    ]);

    expect(outA.result.diagnostics).toHaveLength(1);
    expect(outA.result.diagnostics[0].ruleId).toBe('rule-alpha');
    expect(outA.result.diagnostics[0].severity).toBe('error');
    expect(outA.result.diagnostics[0].message).toBe('Found ALPHA');

    expect(outB.result.diagnostics).toHaveLength(1);
    expect(outB.result.diagnostics[0].ruleId).toBe('rule-beta');
    expect(outB.result.diagnostics[0].severity).toBe('warn');
    expect(outB.result.diagnostics[0].message).toBe('Found BETA');

    sessionA.dispose();
    sessionB.dispose();
    expect(sessionA.disposed).toBe(true);
    expect(sessionB.disposed).toBe(true);
  });
});
