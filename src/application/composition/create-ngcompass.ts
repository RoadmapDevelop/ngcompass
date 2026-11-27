/**
 * @fileoverview Explicit CLI & application composition root (ARC-10).
 *
 * This is the single wiring point where concrete implementations
 * (angularAdapter, built-in rules, built-in reporters, cache context, and worker paths)
 * are assembled and injected into commands or programmatic callers.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createCacheContext,
  createDiskCachePortAdapter,
  createMemoryCachePortAdapter,
  createNodeFileSystemPort,
  type CacheContext,
} from '../../infrastructure/index.js';
import {
  CORE_CAPABILITIES,
  createCapabilityRegistry,
  type CachePort,
  type CapabilityRegistry,
  type FileSystemPort,
  type FrameworkAdapter,
  type RuleDefinition,
} from '../../core/index.js';
import { createAngularAdapter } from '../../frameworks/angular/index.js';
import {
  getReporter,
  type Reporter,
  type ReporterFormat,
} from '../../reporters/index.js';
import {
  angularRules,
  registerAllBuiltinRules,
  RuleRegistry,
} from '../../rules/index.js';

export type ReporterFactoryOptions = Parameters<typeof getReporter>[1];

export interface NgCompassWorkerPaths {
  readonly executionWorkerPath?: string;
  readonly typeAwareWorkerPath?: string;
}

export type ReporterFactory = (
  format: ReporterFormat,
  options?: ReporterFactoryOptions
) => Reporter;

export interface CreateNgCompassOptions {
  /** Framework adapters wired into this application instance (defaults to [angularAdapter]). */
  readonly frameworks?: readonly FrameworkAdapter<unknown>[];
  /** Optional custom CapabilityRegistry (defaults to core + framework capabilities). */
  readonly capabilities?: CapabilityRegistry;
  /** Cache context instance (defaults to createCacheContext()). */
  readonly cache?: CacheContext;
  /** Reporter factory (defaults to built-in getReporter). */
  readonly createReporter?: ReporterFactory;
  /** Explicit RuleRegistry instance (defaults to a fresh RuleRegistry populated on initializeRules). */
  readonly ruleRegistry?: RuleRegistry;
  /** Built-in rule initializer (defaults to registerAllBuiltinRules(ruleRegistry); pass a no-op in isolated tests). */
  readonly initializeBuiltinRules?: (registry: RuleRegistry) => void;
  /** Additional native RuleDefinitions supplied programmatically. */
  readonly customRules?: readonly RuleDefinition<unknown, unknown>[];
  /** Optional injected worker script paths for parallel & type-aware execution. */
  readonly workerPaths?: NgCompassWorkerPaths;
  /** Optional injected FileSystemPort (defaults to Node filesystem adapter). */
  readonly fileSystem?: FileSystemPort;
  /** Optional persistent CachePort backing AnalysisArtifactStore (defaults to disk/memory adapter). */
  readonly artifactCache?: CachePort<unknown>;
}

export interface NgCompassApplication {
  readonly frameworks: readonly FrameworkAdapter<unknown>[];
  readonly capabilities: CapabilityRegistry;
  readonly cache: CacheContext;
  readonly artifactCache: CachePort<unknown>;
  readonly ruleRegistry: RuleRegistry;
  readonly customRules: readonly RuleDefinition<unknown, unknown>[];
  readonly workerPaths: NgCompassWorkerPaths;
  readonly fileSystem: FileSystemPort;
  getFramework(id: string): FrameworkAdapter<unknown> | undefined;
  createReporter(
    format: ReporterFormat,
    options?: ReporterFactoryOptions
  ): Reporter;
  initializeRules(): void;
  dispose(): Promise<void>;
}

function resolveDefaultWorkerPaths(): NgCompassWorkerPaths {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidateDirs = [
    here,
    join(here, '..', '..', '..', 'dist'),
  ];

  const findBuiltWorker = (baseName: string): string | undefined => {
    for (const dir of candidateDirs) {
      for (const ext of ['.js', '.cjs']) {
        const candidate = join(dir, `${baseName}${ext}`);
        if (existsSync(candidate)) return candidate;
      }
    }
    return undefined;
  };

  return {
    executionWorkerPath: findBuiltWorker('execution-worker'),
    typeAwareWorkerPath: findBuiltWorker('type-aware-worker'),
  };
}

/**
 * Constructs an explicit, isolated NgCompass application instance with all
 * dependencies wired at the composition root.
 */
export function createNgCompass(
  options: CreateNgCompassOptions = {}
): NgCompassApplication {
  const frameworks: readonly FrameworkAdapter<unknown>[] =
    options.frameworks ?? [createAngularAdapter(angularRules)];

  const capabilities =
    options.capabilities ??
    createCapabilityRegistry([
      ...CORE_CAPABILITIES,
      ...frameworks.flatMap((fw) => fw.capabilities),
    ]);

  const cache = options.cache ?? createCacheContext();
  const cachePath =
    typeof cache.getCachePath === 'function'
      ? cache.getCachePath()
      : '[memory]';
  const artifactCache: CachePort<unknown> =
    options.artifactCache ??
    (cachePath && cachePath !== '[memory]'
      ? createDiskCachePortAdapter({ path: join(cachePath, 'artifacts') })
      : createMemoryCachePortAdapter());
  const ruleRegistry = options.ruleRegistry ?? new RuleRegistry();
  const fileSystem: FileSystemPort =
    options.fileSystem ?? createNodeFileSystemPort();
  const defaultReporterFactory: ReporterFactory = (format, reporterOptions) =>
    getReporter(format, {
      fileSystem,
      ...reporterOptions,
    });
  const reporterFactory = options.createReporter ?? defaultReporterFactory;
  const initBuiltinRules =
    options.initializeBuiltinRules ??
    ((registry: RuleRegistry) => {
      registerAllBuiltinRules(registry);
    });
  const customRules = options.customRules ?? [];
  const workerPaths: NgCompassWorkerPaths =
    options.workerPaths ?? resolveDefaultWorkerPaths();

  const frameworksById = new Map<string, FrameworkAdapter<unknown>>(
    frameworks.map((fw) => [fw.id, fw])
  );

  let rulesInitialized = ruleRegistry.size > 0;

  return {
    frameworks,
    capabilities,
    cache,
    artifactCache,
    ruleRegistry,
    customRules,
    workerPaths,
    fileSystem,
    getFramework(id: string): FrameworkAdapter<unknown> | undefined {
      return frameworksById.get(id);
    },
    createReporter(
      format: ReporterFormat,
      reporterOptions?: ReporterFactoryOptions
    ): Reporter {
      return reporterFactory(format, reporterOptions);
    },
    initializeRules(): void {
      if (rulesInitialized) return;
      initBuiltinRules(ruleRegistry);
      rulesInitialized = true;
    },
    async dispose(): Promise<void> {
      await cache.flush();
    },
  };
}
