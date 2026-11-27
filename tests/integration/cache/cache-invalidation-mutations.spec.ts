/**
 * @fileoverview Real-disk cache-invalidation mutation integration tests (ARC-25).
 *
 * Uses isolated temp directories and real disk I/O to prove zero stale cache
 * hits across all five required mutation vectors:
 *   1. TypeScript (.ts) file mutation
 *   2. External HTML template & SCSS stylesheet mutation
 *   3. Rule options / severity mutation
 *   4. Angular version / project configHash mutation
 *   5. Framework adapter version & parser version bumps
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCoreLanguageProviders,
  parseHtml,
} from '../../../src/languages/index.js';
import {
  buildCacheKeyContext,
  createCacheContext,
  createDiskCachePortAdapter,
  createNodeFileSystemPort,
  defaultNodeFileSystemPort,
  type CacheKeyContextOptions,
} from '../../../src/infrastructure/index.js';
import { createTypeAwareAnalysisContext } from '../../../src/frameworks/angular/index.js';
import {
  defineCapability,
  requireCapability,
  SOURCE_TEXT_CAPABILITY,
  type ArtifactProvider,
  type NormalizedAnalyzerConfig,
} from '../../../src/core/index.js';
import {
  createCachedArtifactStore,
  createRuleExecutionAdapter,
  createRuleExecutor,
  runAnalysis,
  type ArtifactCacheCodec,
} from '../../../src/analysis/index.js';
import { buildExecutionPlan } from '../../../src/analysis/planning/index.js';
import {
  createBuiltinRuleRegistry,
  getEnabledRules,
  resolveRules,
} from '../../../src/rules/index.js';

const TEMPLATE_DIGEST_CAP = defineCapability<{
  readonly text: string;
  readonly nodeCount: number;
}>('test.template-digest', '1.0.0');

const STYLE_DIGEST_CAP = defineCapability<{
  readonly length: number;
  readonly hasImport: boolean;
}>('test.style-digest', '1.0.0');

const JSON_CODEC: ArtifactCacheCodec<unknown> = {
  serialize: (value) => value,
  deserialize: (payload) => payload,
};

async function runRealDiskAnalysis(params: {
  readonly rootDir: string;
  readonly cacheDir: string;
  readonly files: readonly string[];
  readonly rulesConfig: Record<string, unknown>;
  readonly cacheKeyOptions?: CacheKeyContextOptions;
}): Promise<{
  readonly precomputedHit: boolean;
  readonly diagnostics: ReadonlyArray<{
    readonly ruleName: string;
    readonly severity: string;
    readonly filePath: string;
  }>;
}> {
  const registry = createBuiltinRuleRegistry();
  const config: NormalizedAnalyzerConfig = {
    rules: params.rulesConfig as NormalizedAnalyzerConfig['rules'],
    extends: [],
    include: ['**/*.ts', '**/*.html', '**/*.scss'],
    exclude: [],
  };
  const resolved = await resolveRules(config, params.rootDir, { registry });
  if (!resolved.ok) throw resolved.error;
  const activeRules = getEnabledRules(resolved.data.rules);

  const cache = createCacheContext({ disk: { path: params.cacheDir } });
  const cacheKeyCtx = buildCacheKeyContext(
    Array.from(activeRules.keys()),
    params.cacheKeyOptions
  );

  const planResult = await buildExecutionPlan({
    files: params.files,
    rules: activeRules,
    rootDir: params.rootDir,
    cache,
    cacheKeyCtx,
    fs: defaultNodeFileSystemPort,
  });
  if (!planResult.ok) throw planResult.error;

  const precomputedHit = Boolean(planResult.data.precomputedAnalysis);
  const adapter = createRuleExecutionAdapter(registry);
  const ruleExecutor = createRuleExecutor(
    adapter.executeBatchedRules,
    adapter.isRegisteredRule
  );

  const analysisResult = await runAnalysis(planResult.data, {
    rootDir: params.rootDir,
    files: params.files,
    cache,
    maxWorkers: 1,
    ruleExecutor,
    fileSystem: defaultNodeFileSystemPort,
    createTypeAwareContext: (rootDir, files, parserOptions, ctxOptions) =>
      createTypeAwareAnalysisContext(
        rootDir,
        files,
        parserOptions,
        ctxOptions,
        defaultNodeFileSystemPort
      ),
  });
  if (!analysisResult.ok) throw analysisResult.error;
  await cache.flush();

  const diagnostics = analysisResult.data.results.flatMap((r) =>
    r.failures.map((f) => ({
      ruleName: f.ruleName,
      severity: f.severity,
      filePath: f.filePath,
    }))
  );

  return { precomputedHit, diagnostics };
}

describe('Cache invalidation mutation suite (ARC-25)', () => {
  let tempDir: string;
  let projectDir: string;
  let cacheDir: string;
  let compTs: string;
  let compHtml: string;
  let compScss: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'ngcompass-invalidation-'));
    projectDir = path.join(tempDir, 'project');
    cacheDir = path.join(tempDir, 'cache');
    await mkdir(path.join(projectDir, 'src'), { recursive: true });

    compTs = path.join(projectDir, 'src', 'hero.component.ts').replace(/\\/g, '/');
    compHtml = path.join(projectDir, 'src', 'hero.component.html').replace(/\\/g, '/');
    compScss = path.join(projectDir, 'src', 'hero.component.scss').replace(/\\/g, '/');

    await writeFile(
      path.join(projectDir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'bundler',
          strict: true,
        },
        include: ['src/**/*.ts'],
      }),
      'utf8'
    );

    await writeFile(
      compTs,
      [
        "import { ChangeDetectionStrategy, Component } from '@angular/core';",
        '@Component({',
        "  selector: 'app-hero',",
        "  templateUrl: './hero.component.html',",
        "  styleUrl: './hero.component.scss',",
        '  changeDetection: ChangeDetectionStrategy.OnPush,',
        '})',
        'export class HeroComponent {',
        '  title = "Hero";',
        '  computeTitle(id: number): string { return `${this.title}-${id}`; }',
        '}',
      ].join('\n'),
      'utf8'
    );
    await writeFile(compHtml, '<h1>{{ title }}</h1>\n', 'utf8');
    await writeFile(compScss, '.hero { color: navy; }\n', 'utf8');
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('invalidates cached analysis when a .ts source file mutates', async () => {
    const files = [compTs, compHtml, compScss];
    const rulesConfig = {
      'prefer-on-push-component-change-detection': 'error',
    };

    const cold = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
    });
    expect(cold.precomputedHit).toBe(false);
    expect(cold.diagnostics).toHaveLength(0);

    const warm = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
    });
    expect(warm.precomputedHit).toBe(true);
    expect(warm.diagnostics).toHaveLength(0);

    // Mutate .ts file to drop ChangeDetectionStrategy.OnPush.
    await writeFile(
      compTs,
      [
        "import { Component } from '@angular/core';",
        '@Component({',
        "  selector: 'app-hero',",
        "  templateUrl: './hero.component.html',",
        "  styleUrl: './hero.component.scss',",
        '})',
        'export class HeroComponent {',
        '  title = "Hero";',
        '}',
      ].join('\n'),
      'utf8'
    );

    const afterTsMutation = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
    });
    expect(afterTsMutation.precomputedHit).toBe(false);
    expect(afterTsMutation.diagnostics).toHaveLength(1);
    expect(afterTsMutation.diagnostics[0]?.ruleName).toBe(
      'prefer-on-push-component-change-detection'
    );
  });

  it('invalidates cached analysis and disk artifacts when external .html or .scss files mutate', async () => {
    const files = [compTs, compHtml, compScss];
    const rulesConfig = { 'template-no-call-expression': 'error' };

    const cold = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
    });
    expect(cold.precomputedHit).toBe(false);
    expect(cold.diagnostics).toHaveLength(0);

    const warm = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
    });
    expect(warm.precomputedHit).toBe(true);

    // Mutate external .html template to introduce a method call in interpolation.
    await writeFile(compHtml, '<h1>{{ computeTitle(42) }}</h1>\n', 'utf8');

    const afterHtmlMutation = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
    });
    expect(afterHtmlMutation.precomputedHit).toBe(false);
    expect(afterHtmlMutation.diagnostics).toHaveLength(1);
    expect(afterHtmlMutation.diagnostics[0]?.ruleName).toBe(
      'template-no-call-expression'
    );

    // Also verify external .scss mutation invalidates persisted disk artifact store.
    const diskCache = createDiskCachePortAdapter({
      path: path.join(cacheDir, 'scss-artifacts'),
    });
    const styleComputeSpy = vi.fn((content: string) => ({
      length: content.length,
      hasImport: content.includes('@import'),
    }));
    const makeStore = () =>
      createCachedArtifactStore({
        workspaceRoot: projectDir,
        projectId: 'hero',
        projectConfigHash: 'cfg-1',
        frameworkAdapterId: 'angular',
        frameworkAdapterVersion: '19.1.0',
        parserVersion: '0.112.0',
        providers: [
          ...createCoreLanguageProviders(createNodeFileSystemPort()),
          {
            provides: STYLE_DIGEST_CAP,
            scope: 'file',
            dependsOn: [requireCapability(SOURCE_TEXT_CAPABILITY)],
            compute: (ctx) =>
              styleComputeSpy(
                ctx.dependencies.require(SOURCE_TEXT_CAPABILITY).content
              ),
          },
        ],
        persistentCache: diskCache,
        codecs: new Map([[STYLE_DIGEST_CAP.id, JSON_CODEC]]),
      });

    const firstStyle = await makeStore().getArtifact(
      STYLE_DIGEST_CAP,
      compScss
    );
    expect(firstStyle.source).toBe('computed');
    expect(firstStyle.value.hasImport).toBe(false);

    const warmStyle = await makeStore().getArtifact(STYLE_DIGEST_CAP, compScss);
    expect(warmStyle.source).toBe('disk');

    await writeFile(
      compScss,
      "@import './theme';\n.hero { color: red; }\n",
      'utf8'
    );

    const afterScssMutation = await makeStore().getArtifact(
      STYLE_DIGEST_CAP,
      compScss
    );
    expect(afterScssMutation.source).toBe('computed');
    expect(afterScssMutation.value.hasImport).toBe(true);
    expect(styleComputeSpy).toHaveBeenCalledTimes(2);
  });

  it('invalidates cached analysis when rule severity or options change', async () => {
    const files = [compTs, compHtml, compScss];
    await writeFile(
      compTs,
      [
        "import { Component } from '@angular/core';",
        "@Component({ selector: 'app-hero', templateUrl: './hero.component.html' })",
        'export class HeroComponent {}',
      ].join('\n'),
      'utf8'
    );

    const first = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig: { 'prefer-on-push-component-change-detection': 'warn' },
    });
    expect(first.precomputedHit).toBe(false);
    expect(first.diagnostics).toHaveLength(1);
    expect(first.diagnostics[0]?.severity).toBe('warn');

    const changedSeverity = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig: { 'prefer-on-push-component-change-detection': 'error' },
    });
    expect(changedSeverity.precomputedHit).toBe(false);
    expect(changedSeverity.diagnostics).toHaveLength(1);
    expect(changedSeverity.diagnostics[0]?.severity).toBe('error');

    const changedOptions = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig: {
        'prefer-on-push-component-change-detection': {
          severity: 'error',
          options: { ignoreStandalone: true },
        },
      },
    });
    expect(changedOptions.precomputedHit).toBe(false);
  });

  it('invalidates cached analysis and artifacts when Angular version, configHash, adapter version, or parser version changes', async () => {
    const files = [compTs, compHtml, compScss];
    const rulesConfig = {
      'prefer-on-push-component-change-detection': 'error',
    };

    const baseCtx: CacheKeyContextOptions = {
      frameworkAdapterId: 'angular',
      frameworkAdapterVersion: '19.1.0',
      projectId: 'hero-app',
      projectConfigHash: 'ng19-strict-a',
      parserVersion: '0.112.0',
    };

    const cold = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
      cacheKeyOptions: baseCtx,
    });
    expect(cold.precomputedHit).toBe(false);

    const warm = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
      cacheKeyOptions: baseCtx,
    });
    expect(warm.precomputedHit).toBe(true);

    // Project configHash / Angular version change invalidates plan & analysis cache.
    const afterConfigChange = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
      cacheKeyOptions: { ...baseCtx, projectConfigHash: 'ng20-strict-b' },
    });
    expect(afterConfigChange.precomputedHit).toBe(false);

    // Adapter version bump invalidates plan & analysis cache.
    const afterAdapterBump = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
      cacheKeyOptions: { ...baseCtx, frameworkAdapterVersion: '20.0.0' },
    });
    expect(afterAdapterBump.precomputedHit).toBe(false);

    // Parser version bump invalidates plan & analysis cache AND persisted artifact store.
    const afterParserBump = await runRealDiskAnalysis({
      rootDir: projectDir,
      cacheDir,
      files,
      rulesConfig,
      cacheKeyOptions: { ...baseCtx, parserVersion: '0.113.0' },
    });
    expect(afterParserBump.precomputedHit).toBe(false);

    const diskCache = createDiskCachePortAdapter({
      path: path.join(cacheDir, 'versioned-artifacts'),
    });
    const parseSpy = vi.fn((content: string) => ({
      text: content.trim(),
      nodeCount: parseHtml(content).rootNodes.length,
    }));

    const makeArtifactStore = (opts: {
      readonly configHash: string;
      readonly adapterVersion: string;
      readonly parserVersion: string;
    }) => {
      const templateProvider: ArtifactProvider<{
        readonly text: string;
        readonly nodeCount: number;
      }> = {
        provides: TEMPLATE_DIGEST_CAP,
        scope: 'file',
        dependsOn: [requireCapability(SOURCE_TEXT_CAPABILITY)],
        compute: (ctx) =>
          parseSpy(ctx.dependencies.require(SOURCE_TEXT_CAPABILITY).content),
      };
      return createCachedArtifactStore({
        workspaceRoot: projectDir,
        projectId: 'hero-app',
        projectConfigHash: opts.configHash,
        frameworkAdapterId: 'angular',
        frameworkAdapterVersion: opts.adapterVersion,
        parserVersion: opts.parserVersion,
        providers: [
          ...createCoreLanguageProviders(createNodeFileSystemPort()),
          templateProvider,
        ],
        persistentCache: diskCache,
        codecs: new Map([[TEMPLATE_DIGEST_CAP.id, JSON_CODEC]]),
      });
    };

    const a1 = await makeArtifactStore({
      configHash: 'cfg-1',
      adapterVersion: '19.1.0',
      parserVersion: '0.112.0',
    }).getArtifact(TEMPLATE_DIGEST_CAP, compHtml);
    expect(a1.source).toBe('computed');

    const a2 = await makeArtifactStore({
      configHash: 'cfg-1',
      adapterVersion: '19.1.0',
      parserVersion: '0.112.0',
    }).getArtifact(TEMPLATE_DIGEST_CAP, compHtml);
    expect(a2.source).toBe('disk');

    const a3 = await makeArtifactStore({
      configHash: 'cfg-2',
      adapterVersion: '19.1.0',
      parserVersion: '0.112.0',
    }).getArtifact(TEMPLATE_DIGEST_CAP, compHtml);
    expect(a3.source).toBe('computed');

    const a4 = await makeArtifactStore({
      configHash: 'cfg-1',
      adapterVersion: '20.0.0',
      parserVersion: '0.112.0',
    }).getArtifact(TEMPLATE_DIGEST_CAP, compHtml);
    expect(a4.source).toBe('computed');

    const a5 = await makeArtifactStore({
      configHash: 'cfg-1',
      adapterVersion: '19.1.0',
      parserVersion: '0.113.0',
    }).getArtifact(TEMPLATE_DIGEST_CAP, compHtml);
    expect(a5.source).toBe('computed');

    expect(parseSpy).toHaveBeenCalledTimes(4);
  });
});
