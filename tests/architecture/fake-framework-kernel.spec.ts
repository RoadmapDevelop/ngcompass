/**
 * @fileoverview ARC-12 End-to-End Fake FrameworkAdapter Architecture Test.
 *
 * Proves Epic 2's exit criterion: the analysis kernel executes supplied rules
 * through an in-memory fake FrameworkAdapter with ZERO imports from @ngcompass/rules
 * or any Angular module, verifying detection, capability planning, deduplicated
 * artifact materialization, cache namespacing, and deterministic diagnostics.
 */
import { describe, expect, it } from 'vitest';
import {
  SOURCE_TEXT_CAPABILITY,
  defineCapability,
  defineRule,
  requireCapability,
  type ArtifactProvider,
  type FrameworkAdapter,
  type Workspace,
} from '../../packages/common/src/index.js';
import { runKernelAnalysis } from '../../packages/engine/src/analysis/kernel-runner.js';
import { collectProductionSourceFiles } from './source-scanner.js';

interface FakeLangProject {
  readonly projectId: string;
  readonly root: string;
  readonly configHash: string;
}

interface FakeLangAst {
  readonly filePath: string;
  readonly tokens: readonly { readonly text: string; readonly line: number }[];
}

interface FakeLangProjectIndex {
  readonly projectId: string;
  readonly bannedToken: string;
}

const FAKE_LANG_AST = defineCapability<FakeLangAst>(
  'fakelang.ast',
  '1.0.0',
  'Parsed token AST for fake-lang source files.'
);

const FAKE_LANG_PROJECT = defineCapability<FakeLangProjectIndex>(
  'fakelang.project',
  '1.0.0',
  'Project-level configuration index for fake-lang.'
);

function createFakeWorkspace(
  filesMap: Readonly<Record<string, string>>
): Workspace {
  return {
    root: '/virtual-fakelang-repo',
    files: Object.keys(filesMap).sort(),
    readFile: async (rel) => filesMap[rel],
    exists: async (rel) => rel in filesMap,
  };
}

function createFakeLangAdapter(): FrameworkAdapter<FakeLangProject> {
  return {
    id: 'fake-lang',
    displayName: 'FakeLang',
    capabilities: [FAKE_LANG_AST, FAKE_LANG_PROJECT],
    async detect(workspace) {
      const raw = await workspace.readFile('fakelang.json');
      if (!raw) {
        return {
          adapterId: 'fake-lang',
          detected: false,
          confidence: 'low',
          projects: [],
        };
      }
      const config = JSON.parse(raw) as {
        projects: Array<{ id: string; root: string; version: string }>;
      };
      return {
        adapterId: 'fake-lang',
        detected: true,
        confidence: 'high',
        projects: config.projects.map((p) => ({
          projectId: p.id,
          adapterId: 'fake-lang',
          root: p.root,
          sourceRoot: `${p.root}/src`,
          version: p.version,
          configHash: `fl-${p.id}-${p.version}`,
        })),
      };
    },
    loadProject(_workspace, detected): FakeLangProject {
      return {
        projectId: detected.projectId,
        root: detected.root,
        configHash: detected.configHash,
      };
    },
    createArtifactProviders(project): readonly ArtifactProvider<unknown>[] {
      const astProvider: ArtifactProvider<FakeLangAst> = {
        provides: FAKE_LANG_AST,
        scope: 'file',
        dependsOn: [requireCapability(SOURCE_TEXT_CAPABILITY)],
        compute(ctx): FakeLangAst {
          const source = ctx.dependencies.require(SOURCE_TEXT_CAPABILITY);
          const tokens = source.content
            .split('\n')
            .map((line, idx) => ({ text: line.trim(), line: idx + 1 }))
            .filter((entry) => entry.text.length > 0);
          return { filePath: source.filePath, tokens };
        },
      };

      const projectProvider: ArtifactProvider<FakeLangProjectIndex> = {
        provides: FAKE_LANG_PROJECT,
        scope: 'project',
        dependsOn: [],
        cacheVersion: project.configHash,
        compute(): FakeLangProjectIndex {
          return { projectId: project.projectId, bannedToken: 'FORBIDDEN' };
        },
      };

      return [astProvider, projectProvider];
    },
  };
}

describe('ARC-12 End-to-End Fake FrameworkAdapter Kernel Architecture Test', () => {
  it('executes detection, capability planning, deduplicated materialization, and rule reporting with zero Angular or built-in rules', async () => {
    const workspace = createFakeWorkspace({
      'fakelang.json': JSON.stringify({
        projects: [
          { id: 'svc-a', root: 'apps/a', version: '1.0.0' },
          { id: 'svc-b', root: 'apps/b', version: '2.0.0' },
        ],
      }),
      'apps/a/src/main.fl': 'OK_INIT\nFORBIDDEN\n',
      'apps/a/src/helper.fl': 'OK_HELPER\nDEPRECATED\n',
      'apps/b/src/entry.fl': 'FORBIDDEN\n',
    });

    const noForbiddenRule = defineRule({
      id: 'fakelang-no-forbidden',
      meta: {
        id: 'fakelang-no-forbidden',
        description: 'Disallow project-banned tokens.',
        category: 'correctness',
        defaultSeverity: 'error',
        tags: ['fakelang'],
        analysisKind: 'syntax',
      },
      requirements: {
        capabilities: [
          requireCapability(FAKE_LANG_AST),
          requireCapability(FAKE_LANG_PROJECT),
        ],
      },
      create(ctx) {
        return {
          onFile() {
            const ast = ctx.capabilities.require(FAKE_LANG_AST);
            const proj = ctx.capabilities.require(FAKE_LANG_PROJECT);
            for (const token of ast.tokens) {
              if (token.text === proj.bannedToken) {
                ctx.report({
                  message: `Banned token "${proj.bannedToken}" in ${proj.projectId}.`,
                  location: { file: ctx.filePath, line: token.line, column: 1 },
                });
              }
            }
          },
        };
      },
    });

    const noDeprecatedRule = defineRule({
      id: 'fakelang-no-deprecated',
      meta: {
        id: 'fakelang-no-deprecated',
        description: 'Warn on DEPRECATED directives.',
        category: 'best-practice',
        defaultSeverity: 'warn',
        tags: ['fakelang'],
        analysisKind: 'syntax',
      },
      requirements: {
        capabilities: [requireCapability(FAKE_LANG_AST)],
      },
      create(ctx) {
        return {
          onFile() {
            const ast = ctx.capabilities.require(FAKE_LANG_AST);
            for (const token of ast.tokens) {
              if (token.text === 'DEPRECATED') {
                ctx.report({
                  message: 'Avoid DEPRECATED directive.',
                  location: { file: ctx.filePath, line: token.line, column: 1 },
                });
              }
            }
          },
        };
      },
    });

    const output = await runKernelAnalysis({
      workspace,
      adapter: createFakeLangAdapter(),
      rules: [noForbiddenRule, noDeprecatedRule],
      fileFilter: (file) => file.endsWith('.fl'),
    });

    expect(output.detectedProjects.map((p) => p.projectId)).toEqual([
      'svc-a',
      'svc-b',
    ]);
    expect(output.cacheNamespaces).toEqual([
      'fake-lang:svc-a:fl-svc-a-1.0.0',
      'fake-lang:svc-b:fl-svc-b-2.0.0',
    ]);

    // Deduplication invariant: 3 files analyzed by 2 rules -> each file parsed ONCE (3),
    // and each project index computed ONCE per project (2).
    expect(output.artifactComputeCounts['source.text']).toBe(3);
    expect(output.artifactComputeCounts['fakelang.ast']).toBe(3);
    expect(output.artifactComputeCounts['fakelang.project']).toBe(2);

    expect(output.result.frameworkId).toBe('fake-lang');
    expect(output.result.stats.totalFiles).toBe(3);
    expect(output.result.stats.totalErrors).toBe(2);
    expect(output.result.stats.totalWarnings).toBe(1);
    expect(
      output.result.diagnostics.map((d) => ({
        ruleId: d.ruleId,
        file: d.location.file,
        line: d.location.line,
        severity: d.severity,
      }))
    ).toEqual([
      {
        ruleId: 'fakelang-no-deprecated',
        file: 'apps/a/src/helper.fl',
        line: 2,
        severity: 'warn',
      },
      {
        ruleId: 'fakelang-no-forbidden',
        file: 'apps/a/src/main.fl',
        line: 2,
        severity: 'error',
      },
      {
        ruleId: 'fakelang-no-forbidden',
        file: 'apps/b/src/entry.fl',
        line: 1,
        severity: 'error',
      },
    ]);
  });

  it('confirms kernel-runner and artifact-materializer import zero Angular, built-in rules, or fs modules', () => {
    const files = collectProductionSourceFiles();
    const targetPaths = new Set([
      'packages/engine/src/analysis/kernel-runner.ts',
      'packages/engine/src/analysis/artifact-materializer.ts',
    ]);

    const inspected = files.filter((f) => targetPaths.has(f.relativePath));
    expect(inspected).toHaveLength(2);

    for (const file of inspected) {
      for (const ref of file.imports) {
        expect(ref.specifier).not.toMatch(/angular/i);
        expect(ref.specifier).not.toContain('@ngcompass/rules');
        expect(ref.specifier).not.toMatch(/^(node:)?fs(\/promises)?$/);
      }
    }
  });
});
