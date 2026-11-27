import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createCoreLanguageProviders } from '../../../../src/languages/index.js';
import {
  createMemoryFileSystemPort,
  requireCapability,
  STYLE_AST_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  type ArtifactProvider,
  type RuleDefinition,
  type Workspace,
} from '../../../../src/core/index.js';
import { runKernelAnalysis } from '../../../../src/analysis/analysis/kernel-runner.js';
import { createAnalysisArtifactStore } from '../../../../src/analysis/artifacts/index.js';
import {
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  angularAdapter,
} from '../../../../src/frameworks/angular/index.js';

describe('Language & Angular ArtifactProviders in AnalysisArtifactStore (ARC-23)', () => {
  it('materializes TS, CSS, and Angular template ASTs once without creating a TS Program on syntax-only runs', async () => {
    const workspaceRoot = path.resolve('virtual-ng-app');
    const files: Record<string, string> = {
      [path.join(workspaceRoot, 'angular.json')]: JSON.stringify({
        version: 1,
        projects: {
          app: { root: '', sourceRoot: 'src', projectType: 'application' },
        },
      }),
      [path.join(workspaceRoot, 'package.json')]: JSON.stringify({
        dependencies: { '@angular/core': '^19.1.0' },
      }),
      [path.join(workspaceRoot, 'src/app.component.ts')]:
        'export class AppComponent { count = 1; }',
      [path.join(workspaceRoot, 'src/app.component.html')]:
        '<div class="card">{{ count }}</div>',
      [path.join(workspaceRoot, 'src/app.component.css')]:
        '.card { display: flex; }',
    };

    const fs = createMemoryFileSystemPort(files);
    const workspace: Workspace = {
      root: workspaceRoot,
      files: [
        'angular.json',
        'package.json',
        'src/app.component.ts',
        'src/app.component.html',
        'src/app.component.css',
      ],
      async readFile(relativePath: string): Promise<string | undefined> {
        const full = path.join(workspaceRoot, relativePath);
        return (await fs.exists(full)) ? fs.readFile(full) : undefined;
      },
      async exists(relativePath: string): Promise<boolean> {
        return fs.exists(path.join(workspaceRoot, relativePath));
      },
    };

    const detection = await angularAdapter.detect(workspace);
    expect(detection.detected).toBe(true);
    const project = await angularAdapter.loadProject(
      workspace,
      detection.projects[0]!
    );

    const typeCheckerComputeSpy = vi.fn();
    const angularProviders: ArtifactProvider<unknown>[] = angularAdapter
      .createArtifactProviders(project)
      .map((provider) =>
        provider.provides.id === ANGULAR_TYPE_CHECKER_CAPABILITY.id
          ? {
              ...provider,
              compute: (ctx) => {
                typeCheckerComputeSpy();
                return provider.compute(ctx);
              },
            }
          : provider
      );

    const store = createAnalysisArtifactStore({
      workspaceRoot,
      projectId: project.projectId,
      cacheNamespace: `angular:${project.projectId}:${project.configHash}`,
      providers: [...createCoreLanguageProviders(fs), ...angularProviders],
    });

    const [ts1, ts2, css1, tpl1, tpl2] = await Promise.all([
      store.get(TYPESCRIPT_AST_CAPABILITY, 'src/app.component.ts'),
      store.get(TYPESCRIPT_AST_CAPABILITY, 'src/app.component.ts'),
      store.get(STYLE_AST_CAPABILITY, 'src/app.component.css'),
      store.get(ANGULAR_TEMPLATE_AST_CAPABILITY, 'src/app.component.html'),
      store.get(ANGULAR_TEMPLATE_AST_CAPABILITY, 'src/app.component.html'),
    ]);

    expect(ts1).toBe(ts2);
    expect(ts1.program?.body.length).toBeGreaterThan(0);
    expect(css1.ast).toBeDefined();
    expect(tpl1).toBe(tpl2);
    expect(tpl1.ast).toBeDefined();

    // Expensive semantic providers were never materialized on this syntax-only run.
    expect(store.has(ANGULAR_TYPE_CHECKER_CAPABILITY)).toBe(false);
    expect(store.has(ANGULAR_PROJECT_CAPABILITY)).toBe(false);
    expect(typeCheckerComputeSpy).not.toHaveBeenCalled();

    const metrics = store.getMetrics().byCapability;
    expect(metrics[TYPESCRIPT_AST_CAPABILITY.id]?.misses).toBe(1);
    expect(metrics[ANGULAR_TEMPLATE_AST_CAPABILITY.id]?.misses).toBe(1);
    expect(metrics[ANGULAR_TYPE_CHECKER_CAPABILITY.id]).toBeUndefined();
  });

  it('shares typescript.ast across multiple syntax rules in runKernelAnalysis without instantiating TypeChecker', async () => {
    const workspace: Workspace = {
      root: '/virtual-kernel-ng',
      files: ['angular.json', 'package.json', 'src/main.ts'],
      async readFile(rel: string): Promise<string | undefined> {
        if (rel === 'angular.json') {
          return JSON.stringify({
            version: 1,
            projects: {
              web: { root: '', sourceRoot: 'src', projectType: 'application' },
            },
          });
        }
        if (rel === 'package.json') {
          return JSON.stringify({
            dependencies: { '@angular/core': '^19.0.0' },
          });
        }
        if (rel === 'src/main.ts') {
          return 'export const answer = 42;';
        }
        return undefined;
      },
      async exists(rel: string): Promise<boolean> {
        return ['angular.json', 'package.json', 'src/main.ts'].includes(rel);
      },
    };

    const makeRule = (id: string): RuleDefinition => ({
      id,
      meta: {
        id,
        description: `Rule ${id}`,
        category: 'correctness',
        defaultSeverity: 'warn',
      },
      requirements: {
        capabilities: [requireCapability(TYPESCRIPT_AST_CAPABILITY)],
      },
      create(context) {
        const tsAst = context.capabilities.require(TYPESCRIPT_AST_CAPABILITY);
        return {
          onFile() {
            if ((tsAst.program?.body.length ?? 0) > 0) {
              context.report({
                message: `Checked ${id}`,
                location: { file: context.filePath, line: 1, column: 1 },
              });
            }
          },
        };
      },
    });

    const output = await runKernelAnalysis({
      workspace,
      adapter: angularAdapter,
      rules: [makeRule('syntax-rule-one'), makeRule('syntax-rule-two')],
      fileFilter: (file) => file.endsWith('.ts'),
    });

    expect(output.result.diagnostics).toHaveLength(2);
    expect(output.artifactComputeCounts[TYPESCRIPT_AST_CAPABILITY.id]).toBe(1);
    expect(
      output.artifactComputeCounts[ANGULAR_TYPE_CHECKER_CAPABILITY.id]
    ).toBeUndefined();
    expect(
      output.artifactComputeCounts[ANGULAR_PROJECT_CAPABILITY.id]
    ).toBeUndefined();
  });
});
