/**
 * @fileoverview ARC-26 vertical slice end-to-end verification.
 *
 * Runs all 3 migrated reference rules (syntax TS, Angular template, Angular type-aware)
 * through AnalysisCoordinator + AnalysisArtifactStore -> Diagnostic -> Console/JSON/SARIF/HTML
 * reporters with zero legacy rule shims or legacy RuleHandlers registered.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  analysisResultToCoreResult,
  type ResolvedRule,
  type Workspace,
} from '../../../src/core/index.js';
import {
  createAnalysisCoordinator,
  createRuleExecutionAdapter,
  createRuleExecutor,
  runKernelAnalysis,
} from '../../../src/analysis/index.js';
import {
  angularAdapter,
  createTypeAwareAnalysisContext,
} from '../../../src/frameworks/angular/index.js';
import { defaultNodeFileSystemPort } from '../../../src/infrastructure/index.js';
import { buildExecutionPlan } from '../../../src/analysis/planning/index.js';
import {
  ConsoleReporter,
  HtmlReporter,
  JsonReporter,
  SarifReporter,
  createTestOutput,
} from '../../../src/reporters/index.js';
import {
  RuleRegistry,
  rxjsRequireTakeUntilDestroyedRule,
  specNoFocusedTestRule,
  templatePreferControlFlowRule,
} from '../../../src/rules/index.js';

const ANGULAR_CORE_STUB = `
export declare function Component(options?: unknown): ClassDecorator;
`;
const RXJS_STUB = `
export declare class Observable<T> {
  pipe(...ops: unknown[]): Observable<T>;
  subscribe(next?: unknown): { unsubscribe(): void };
}
`;

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

async function createSampleWorkspace(): Promise<{
  readonly root: string;
  readonly files: string[];
}> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ngc-vslice-'));
  tempDirs.push(root);

  const write = async (rel: string, content: string): Promise<string> => {
    const full = path.join(root, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content, 'utf8');
    return full;
  };

  await write('angular.json', JSON.stringify({
    version: 1,
    projects: { demo: { root: '', sourceRoot: 'src', projectType: 'application' } },
  }));
  await write('package.json', JSON.stringify({
    name: 'vslice-demo',
    dependencies: { '@angular/core': '19.0.0', rxjs: '7.8.0' },
  }));
  await write('tsconfig.json', JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'ES2022',
      moduleResolution: 'node',
      experimentalDecorators: true,
      noEmit: true,
    },
    include: ['src/**/*.ts'],
  }));
  await write('node_modules/@angular/core/index.d.ts', ANGULAR_CORE_STUB);
  await write(
    'node_modules/@angular/core/package.json',
    JSON.stringify({ name: '@angular/core', types: 'index.d.ts' })
  );
  await write('node_modules/rxjs/index.d.ts', RXJS_STUB);
  await write(
    'node_modules/rxjs/package.json',
    JSON.stringify({ name: 'rxjs', types: 'index.d.ts' })
  );

  const compTs = await write(
    'src/app/demo.component.ts',
    `import { Component } from '@angular/core';
import { Observable } from 'rxjs';

declare const ticks$: Observable<number>;

@Component({
  selector: 'app-demo',
  template: '<div *ngIf="ready">Hello</div>',
})
export class DemoComponent {
  ngOnInit(): void {
    ticks$.subscribe(() => {});
  }
}
`
  );
  const compHtml = await write(
    'src/app/demo.component.html',
    `<div *ngIf="ready">Hello</div>\n`
  );
  const specTs = await write(
    'src/app/demo.component.spec.ts',
    `fdescribe('DemoComponent', () => { it('works', () => {}); });\n`
  );

  return { root, files: [compTs, compHtml, specTs] };
}

describe('ARC-26 Vertical Slice End-to-End Parity (zero legacy shims)', () => {
  it('runs all 3 reference rules via AnalysisCoordinator -> Diagnostic -> Console/JSON/SARIF/HTML reporters', async () => {
    const { root, files } = await createSampleWorkspace();

    const registry = new RuleRegistry();
    registry.registerDefinition(specNoFocusedTestRule);
    registry.registerDefinition(templatePreferControlFlowRule);
    registry.registerDefinition(rxjsRequireTakeUntilDestroyedRule);

    expect(registry.getAll().size).toBe(0);
    expect(registry.getAllDefinitions().size).toBe(3);

    const resolvedRules = new Map<string, ResolvedRule>();
    for (const def of [
      specNoFocusedTestRule,
      templatePreferControlFlowRule,
      rxjsRequireTakeUntilDestroyedRule,
    ]) {
      const metadata = registry.getMetadata(def.id)!;
      resolvedRules.set(def.id, {
        name: def.id,
        severity: def.meta.defaultSeverity === 'error' ? 'error' : 'warn',
        options: {},
        metadata,
      });
    }

    const planResult = await buildExecutionPlan({
      files,
      rules: resolvedRules,
      rootDir: root,
      workerCount: 1,
      fs: defaultNodeFileSystemPort,
    });
    expect(planResult.ok).toBe(true);
    if (!planResult.ok) return;

    const adapter = createRuleExecutionAdapter(registry);
    const ruleExecutor = createRuleExecutor(
      adapter.executeBatchedRules,
      adapter.isRegisteredRule
    );

    const coordinator = createAnalysisCoordinator();
    const analysisRes = await coordinator.run(planResult.data, {
      rootDir: root,
      files,
      maxWorkers: 1,
      parallelThreshold: 10_000,
      ruleExecutor,
      fileSystem: defaultNodeFileSystemPort,
      createTypeAwareContext: (rootDir, rootFiles, parserOptions, ctxOptions) =>
        createTypeAwareAnalysisContext(
          rootDir,
          rootFiles,
          parserOptions,
          ctxOptions,
          defaultNodeFileSystemPort
        ),
    });

    expect(analysisRes.ok).toBe(true);
    if (!analysisRes.ok) return;

    const coreResult = analysisResultToCoreResult(analysisRes.data, {
      frameworkId: 'angular',
    });
    const ruleIds = coreResult.diagnostics.map((d) => d.ruleId).sort();
    expect(ruleIds).toEqual([
      'rxjs-require-takeUntilDestroyed',
      'spec-no-focused-test',
      'template-prefer-control-flow',
    ]);
    expect(
      coreResult.diagnostics.every((d) => /^[0-9a-f]{16}$/.test(d.fingerprint))
    ).toBe(true);

    const summary = {
      ...analysisRes.data.stats,
      totalTasks: planResult.data.tasks.length,
      discoveredFiles: files.length,
      scannedFiles: files.length,
    };

    const factories = [
      (out: ReturnType<typeof createTestOutput>['output']) =>
        new ConsoleReporter(out, { rootDir: root }),
      (out: ReturnType<typeof createTestOutput>['output']) =>
        new JsonReporter(out),
      (out: ReturnType<typeof createTestOutput>['output']) =>
        new SarifReporter(out),
      (out: ReturnType<typeof createTestOutput>['output']) =>
        new HtmlReporter(undefined, out, true),
    ];

    for (const makeReporter of factories) {
      const testOut = createTestOutput();
      const instance = makeReporter(testOut.output);
      instance.report(analysisRes.data.results);
      instance.summary(summary);
      const rendered = testOut.lines.join('\n');
      expect(rendered.length).toBeGreaterThan(0);
      expect(rendered).toContain('spec-no-focused-test');
      expect(rendered).toContain('template-prefer-control-flow');
      expect(rendered).toContain('rxjs-require-takeUntilDestroyed');
    }
  }, 30_000);

  it('executes native RuleDefinitions directly through runKernelAnalysis + angularAdapter + ArtifactMaterializer', async () => {
    const { root } = await createSampleWorkspace();
    const relFiles = [
      'angular.json',
      'package.json',
      'tsconfig.json',
      'src/app/demo.component.ts',
      'src/app/demo.component.html',
      'src/app/demo.component.spec.ts',
    ];
    const workspace: Workspace = {
      root,
      files: relFiles,
      async readFile(rel) {
        try {
          return await fs.readFile(path.join(root, rel), 'utf8');
        } catch {
          return undefined;
        }
      },
      async exists(rel) {
        try {
          await fs.access(path.join(root, rel));
          return true;
        } catch {
          return false;
        }
      },
    };

    const kernelOut = await runKernelAnalysis({
      workspace,
      adapter: angularAdapter,
      rules: [specNoFocusedTestRule, templatePreferControlFlowRule],
      fileFilter: (f) => f.endsWith('.spec.ts') || f.endsWith('.html'),
    });

    expect(kernelOut.result.diagnostics.map((d) => d.ruleId).sort()).toEqual([
      'spec-no-focused-test',
      'template-prefer-control-flow',
    ]);
    expect(kernelOut.artifactComputeCounts['source.text']).toBeGreaterThanOrEqual(2);
    expect(kernelOut.artifactComputeCounts['angular.template.ast']).toBeGreaterThanOrEqual(1);
  });
});
