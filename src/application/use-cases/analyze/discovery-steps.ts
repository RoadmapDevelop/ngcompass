import { readFile } from 'node:fs/promises';
import process from 'node:process';
import {
  DEFAULT_INCLUDE_PATTERNS,
  type CacheContext,
  type NormalizedAnalyzerConfig,
  type ResolvedRulesMap,
} from '../../../core/index.js';
import { scan } from '../../../analysis/index.js';
import {
  defaultNodeFileSystemPort,
  defaultNodeGitPort,
} from '../../../infrastructure/index.js';
import type { Reporter } from '../../../reporters/index.js';
import {
  createBuiltinRuleRegistry,
  getEnabledRules,
  resolveRules,
  type RuleRegistry,
} from '../../../rules/index.js';
import { loadPlugins, resolveConfig } from '../../configuration/index.js';
import type { AnalyzeOptions } from '../models/index.js';
import { resolveParserProjectPath } from './resolve.js';

export interface LoadConfigurationStepInput {
  readonly options: AnalyzeOptions;
  readonly cache: CacheContext;
  readonly reporter: Reporter;
  readonly registry?: RuleRegistry;
}

export interface DiscoverFilesStepInput {
  readonly config: NormalizedAnalyzerConfig;
  readonly options: AnalyzeOptions;
  readonly cache: CacheContext | undefined;
  readonly reporter: Reporter;
}

export interface ResolveRulesStepInput {
  readonly config: NormalizedAnalyzerConfig;
  readonly options: AnalyzeOptions;
  readonly reporter: Reporter;
  readonly registry?: RuleRegistry;
}

function formatConfigValidationIssues(
  issues: ReadonlyArray<{
    readonly path?: ReadonlyArray<string | number>;
    readonly severity: string;
    readonly message: string;
  }>
): string {
  const issueLines = issues.map((issue) => {
    const pathString = issue.path?.join('.') || 'root';
    return `[${issue.severity.toUpperCase()}] ${pathString}: ${issue.message}`;
  });
  return ['Configuration validation failed', ...issueLines].join('\n');
}

async function loadConfiguredPlugins(
  plugins: ReadonlyArray<string> | undefined,
  reporter: Reporter,
  registry?: RuleRegistry
): Promise<void> {
  if (!plugins || plugins.length === 0) return;

  reporter.step(`❯ Loading ${plugins.length} plugin(s)...`);
  const targetRegistry = registry ?? createBuiltinRuleRegistry();
  await loadPlugins({
    plugins,
    configDir: process.cwd(),
    registry: targetRegistry,
  });
  reporter.info(`Loaded ${plugins.length} plugin(s)`);
}

export async function loadConfigurationStep(
  input: LoadConfigurationStepInput
): Promise<{ config: NormalizedAnalyzerConfig } | null> {
  const tStart = performance.now();
  input.reporter.step('❯ Loading configuration...');

  const configResult = await resolveConfig({
    profile: input.options.profile,
    cache: input.cache,
    cwd: process.cwd(),
  });

  if (!configResult.report.valid) {
    input.reporter.error(
      new Error(formatConfigValidationIssues(configResult.report.issues))
    );
    return null;
  }

  if (!configResult.config) {
    input.reporter.error(new Error('No configuration found'));
    return null;
  }

  await loadConfiguredPlugins(
    configResult.config.plugins,
    input.reporter,
    input.registry
  );
  input.reporter.debug(
    `Config resolve: ${(performance.now() - tStart).toFixed(2)}ms`
  );
  return { config: configResult.config };
}

export async function discoverFilesStep(
  input: DiscoverFilesStepInput
): Promise<ReadonlyArray<string> | null> {
  const tStart = performance.now();
  input.reporter.step('❯ Discovering files...');

  const scanResult = await scan({
    rootDir: process.cwd(),
    include: input.config.include ?? [...DEFAULT_INCLUDE_PATTERNS],
    exclude: input.config.exclude ?? [],
    ignorePatterns: input.config.ignorePatterns,
    tsConfigPath: resolveParserProjectPath(
      input.config.parserOptions,
      process.cwd()
    ),
    respectGitignore: true,
    debug: input.options.debug,
    cache: input.cache,
    fs: defaultNodeFileSystemPort,
    git: defaultNodeGitPort,
    useNativeGlob: true,
  });

  if (!scanResult.ok) {
    input.reporter.error(
      new Error(`File discovery failed: ${scanResult.error.message}`)
    );
    return null;
  }

  input.reporter.info(
    `❯ Found ${scanResult.data.files.length} files in ${(performance.now() - tStart).toFixed(0)}ms`
  );
  input.reporter.debug(
    `File discovery: ${(performance.now() - tStart).toFixed(2)}ms`
  );
  return scanResult.data.files;
}

function reportAngularVersionGating(
  angularVersion: string | null,
  skippedByVersion: ReadonlyArray<string>,
  reporter: Reporter
): void {
  if (angularVersion === null) {
    reporter.info(
      '❯ Angular version could not be determined - running all rules. Set "angularVersion" in your config to enable version-aware rule selection.'
    );
    return;
  }

  if (skippedByVersion.length === 0) return;

  reporter.info(
    `❯ Angular ${angularVersion} detected - ${skippedByVersion.length} rules skipped (require a newer Angular)`
  );
  reporter.debug(`Skipped by version: ${skippedByVersion.join(', ')}`);
}

function applySingleRuleFilter(
  config: NormalizedAnalyzerConfig,
  ruleName: string | undefined,
  reporter: Reporter
): NormalizedAnalyzerConfig {
  if (!ruleName) return config;
  reporter.info(`Filtering analysis to single rule: ${ruleName}`);
  return { ...config, rules: { [ruleName]: 'error' }, extends: [] };
}

export async function resolveRulesStep(
  input: ResolveRulesStepInput
): Promise<ResolvedRulesMap | null> {
  const tStart = performance.now();
  input.reporter.step('❯ Loading rules...');
  const effectiveConfig = applySingleRuleFilter(
    input.config,
    input.options.rule,
    input.reporter
  );
  const activeRegistry =
    input.registry && input.registry.size > 0
      ? input.registry
      : createBuiltinRuleRegistry();
  const rulesResult = await resolveRules(effectiveConfig, process.cwd(), {
    registry: activeRegistry,
    readPresetFile: (filePath) => readFile(filePath, 'utf8'),
  });

  if (!rulesResult.ok) {
    input.reporter.error(
      new Error(`Rule resolution failed: ${rulesResult.error.message}`)
    );
    return null;
  }

  const enabledRules = getEnabledRules(rulesResult.data.rules);
  input.reporter.info(
    `❯ Loaded ${enabledRules.size} active rules in ${(performance.now() - tStart).toFixed(0)}ms`
  );
  reportAngularVersionGating(
    input.config.angularVersion,
    rulesResult.data.metadata.skippedByVersion,
    input.reporter
  );
  input.reporter.debug(
    `Rule resolution: ${(performance.now() - tStart).toFixed(2)}ms`
  );
  return enabledRules;
}
