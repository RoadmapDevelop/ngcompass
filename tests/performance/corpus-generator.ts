/**
 * @fileoverview Deterministic synthetic Angular workspace generator for ARC-02 benchmarks.
 *
 * Generates a reproducible medium-to-large Angular workspace inside an isolated
 * temp directory so benchmark runs exercise syntax, template, style, RxJS, SSR,
 * security, and type-aware rules without bloating git with static fixture files.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_BENCHMARK_FEATURE_COUNT = 40;

export type IncrementalVariant = 'original' | 'modified';

export interface BenchmarkCorpusOptions {
  readonly featureCount?: number;
  readonly prefix?: string;
}

export interface BenchmarkCorpus {
  readonly dir: string;
  readonly featureCount: number;
  readonly totalSourceFiles: number;
  readonly incrementalTargetFile: string;
  mutateIncrementalTarget(variant: IncrementalVariant): Promise<void>;
  cleanup(): Promise<void>;
}

type FeatureArchetype = 'clean' | 'reactivity' | 'ssr' | 'security';

const ARCHETYPES: readonly FeatureArchetype[] = [
  'clean',
  'reactivity',
  'ssr',
  'security',
];

function padIndex(index: number): string {
  return String(index).padStart(3, '0');
}

function selectArchetype(index: number): FeatureArchetype {
  return ARCHETYPES[index % ARCHETYPES.length] ?? 'clean';
}

function toJsonFile(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function buildRootFiles(): ReadonlyArray<readonly [string, string]> {
  return [
    [
      'package.json',
      toJsonFile({
        name: 'ngcompass-benchmark-corpus',
        version: '0.0.0',
        private: true,
        dependencies: {
          '@angular/core': '^19.0.0',
          '@angular/common': '^19.0.0',
          '@angular/platform-browser': '^19.0.0',
          rxjs: '^7.8.0',
        },
      }),
    ],
    [
      'angular.json',
      toJsonFile({
        $schema: './node_modules/@angular/cli/lib/config/schema.json',
        version: 1,
        projects: {
          'benchmark-app': {
            projectType: 'application',
            root: '',
            sourceRoot: 'src',
          },
        },
      }),
    ],
    [
      'tsconfig.json',
      toJsonFile({
        compilerOptions: {
          target: 'ES2022',
          module: 'ES2022',
          moduleResolution: 'bundler',
          strict: true,
          experimentalDecorators: true,
        },
        include: ['src/**/*.ts'],
      }),
    ],
    [
      'ngcompass.config.json',
      toJsonFile({
        extends: 'ngcompass:all',
        include: ['src/**/*.ts', 'src/**/*.html'],
        exclude: ['node_modules/**'],
        cache: { enabled: true, location: '.ngcompass-cache' },
      }),
    ],
  ];
}

function buildSharedModels(): string {
  return `export interface FeatureItem {
  readonly id: number;
  readonly label: string;
  readonly active: boolean;
}

export interface FeatureSummary {
  readonly total: number;
  readonly activeCount: number;
}
`;
}

function buildServiceSource(id: string, archetype: FeatureArchetype): string {
  const extraMethod =
    archetype === 'ssr'
      ? `  readViewportWidth(): number {\n    return window.innerWidth;\n  }`
      : `  summarize(items: readonly FeatureItem[]): FeatureSummary {\n    const activeCount = items.filter((item) => item.active).length;\n    return { total: items.length, activeCount };\n  }`;

  return `import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { FeatureItem, FeatureSummary } from '../../shared/models';

@Injectable({ providedIn: 'root' })
export class Feature${id}Service {
  loadItems(): Observable<FeatureItem[]> {
    return of([{ id: ${Number(id)}, label: 'Item ${id}', active: true }]);
  }

${extraMethod}
}
`;
}

function buildComponentBody(
  id: string,
  archetype: FeatureArchetype,
  variant: IncrementalVariant
): string {
  if (variant === 'modified') {
    return `  ngAfterViewInit(): void {
    const node = document.getElementById('feature-${id}');
    if (node) node.setAttribute('data-updated', 'true');
  }`;
  }
  if (archetype === 'reactivity') {
    return `  ngOnInit(): void {
    this.service.loadItems().subscribe((items) => {
      this.items = items;
    });
  }`;
  }
  if (archetype === 'security') {
    return `  getTrustedHtml(input: string): unknown {
    return this.sanitizer.bypassSecurityTrustHtml(input);
  }`;
  }
  return `  formatLabel(item: FeatureItem): string {
    return item.label.toUpperCase();
  }`;
}

function buildComponentSource(
  id: string,
  archetype: FeatureArchetype,
  variant: IncrementalVariant = 'original'
): string {
  const sanitizerImport =
    archetype === 'security'
      ? "import { DomSanitizer } from '@angular/platform-browser';\n"
      : '';
  const sanitizerParam =
    archetype === 'security'
      ? ',\n    private readonly sanitizer: DomSanitizer'
      : '';
  const body = buildComponentBody(id, archetype, variant);

  return `import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
${sanitizerImport}import { FeatureItem } from '../../shared/models';
import { Feature${id}Service } from './feature-${id}.service';

@Component({
  selector: 'app-feature-${id}',
  standalone: true,
  templateUrl: './feature-${id}.component.html',
  styleUrls: ['./feature-${id}.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Feature${id}Component {
  readonly count = signal(0);
  items: FeatureItem[] = [];

  constructor(private readonly service: Feature${id}Service${sanitizerParam}) {}

${body}
}
`;
}

function buildTemplateSource(id: string, archetype: FeatureArchetype): string {
  if (archetype === 'security') {
    return `<section class="feature-${id}">
  <div [innerHTML]="count()"></div>
  <ul>
    <li *ngFor="let item of items">{{ item.label }}</li>
  </ul>
</section>
`;
  }
  return `<section class="feature-${id}">
  <h2>Feature ${id} ({{ count() }})</h2>
  <ul>
    @for (item of items; track item.id) {
      <li>{{ item.label }}</li>
    }
  </ul>
</section>
`;
}

function buildStyleSource(id: string, archetype: FeatureArchetype): string {
  if (archetype === 'ssr') {
    return `.feature-${id} ::ng-deep .legacy-badge {\n  display: inline-block;\n}\n`;
  }
  return `.feature-${id} {\n  display: block;\n}\n`;
}

async function writeRelativeFile(
  rootDir: string,
  relativePath: string,
  content: string
): Promise<void> {
  const fullPath = path.join(rootDir, relativePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, content, 'utf8');
}

/**
 * Generates an isolated, deterministic Angular benchmark corpus on disk.
 */
export async function createBenchmarkCorpus(
  options: BenchmarkCorpusOptions = {}
): Promise<BenchmarkCorpus> {
  const featureCount = options.featureCount ?? DEFAULT_BENCHMARK_FEATURE_COUNT;
  if (!Number.isInteger(featureCount) || featureCount < 1) {
    throw new Error(`featureCount must be a positive integer, got ${featureCount}`);
  }

  const prefix = options.prefix ?? 'ngcompass-arc02-corpus-';
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  const workspaceDir = path.join(tempRoot, 'benchmark-app');
  await fs.mkdir(workspaceDir, { recursive: true });

  const writes: Promise<void>[] = buildRootFiles().map(([rel, content]) =>
    writeRelativeFile(workspaceDir, rel, content)
  );
  await fs.mkdir(path.join(workspaceDir, 'src', 'shared'), { recursive: true });
  await fs.mkdir(path.join(workspaceDir, 'src', 'features'), { recursive: true });
  writes.push(writeRelativeFile(workspaceDir, 'src/shared/models.ts', buildSharedModels()));

  for (let i = 0; i < featureCount; i++) {
    const id = padIndex(i);
    const archetype = selectArchetype(i);
    const baseDir = `src/features/feature-${id}`;
    await fs.mkdir(path.join(workspaceDir, baseDir), { recursive: true });
    writes.push(
      writeRelativeFile(workspaceDir, `${baseDir}/feature-${id}.service.ts`, buildServiceSource(id, archetype)),
      writeRelativeFile(workspaceDir, `${baseDir}/feature-${id}.component.ts`, buildComponentSource(id, archetype)),
      writeRelativeFile(workspaceDir, `${baseDir}/feature-${id}.component.html`, buildTemplateSource(id, archetype)),
      writeRelativeFile(workspaceDir, `${baseDir}/feature-${id}.component.css`, buildStyleSource(id, archetype))
    );
  }

  await Promise.all(writes);
  const realDir = await fs.realpath(workspaceDir);
  const incrementalTargetFile = 'src/features/feature-000/feature-000.component.ts';

  return {
    dir: realDir,
    featureCount,
    totalSourceFiles: featureCount * 4 + 1,
    incrementalTargetFile,
    async mutateIncrementalTarget(variant: IncrementalVariant): Promise<void> {
      const source = buildComponentSource('000', selectArchetype(0), variant);
      await writeRelativeFile(realDir, incrementalTargetFile, source);
    },
    async cleanup(): Promise<void> {
      await fs.rm(tempRoot, { recursive: true, force: true });
    },
  };
}
