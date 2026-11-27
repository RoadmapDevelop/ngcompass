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

export async function loadConfigurationStep(
  options: AnalyzeOptions,
  cache: CacheContext,
  reporter: Reporter,
  registry?: RuleRegistry
): Promise<{ config: NormalizedAnalyzerConfig } | null> {
  const tStart = performance.now();
  reporter.step('❯ Loading configuration...');

  const configResult = await resolveConfig({
    profile: options.profile,
    cache,
    cwd: process.cwd(),
  });

  if (!configResult.report.valid) {
    const issueLines = configResult.report.issues.map((issue) => {
      const pathString = issue.path?.join('.') || 'root';
      return `[${issue.severity.toUpperCase()}] ${pathString}: ${issue.message}`;
    });
    reporter.error(
      new Error(['Configuration validation failed', ...issueLines].join('\n'))
    );
    return null;
  }

  if (!configResult.config) {
    reporter.error(new Error('No configuration found'));
    return null;
  }

  const pluginList = configResult.config.plugins;
  if (pluginList && pluginList.length > 0) {
    reporter.step(`❯ Loading ${pluginList.length} plugin(s)...`);
    const configDir = process.cwd();
    const targetRegistry = registry ?? createBuiltinRuleRegistry();
    await loadPlugins(pluginList, configDir, targetRegistry);
    reporter.info(`Loaded ${pluginList.length} plugin(s)`);
  }

  reporter.debug(
    `Config resolve: ${(performance.now() - tStart).toFixed(2)}ms`
  );
  return { config: configResult.config };
}

export async function discoverFilesStep(
  config: NormalizedAnalyzerConfig,
  options: AnalyzeOptions,
  cache: CacheContext | undefined,
  reporter: Reporter
): Promise<ReadonlyArray<string> | null> {
  const tStart = performance.now();
  reporter.step('❯ Discovering files...');

  const scanResult = await scan({
    rootDir: process.cwd(),
    include: config.include ?? [...DEFAULT_INCLUDE_PATTERNS],
    exclude: config.exclude ?? [],
    ignorePatterns: config.ignorePatterns,
    tsConfigPath: resolveParserProjectPath(config.parserOptions, process.cwd()),
    respectGitignore: true,
    debug: options.debug,
    cache,
    fs: defaultNodeFileSystemPort,
    git: defaultNodeGitPort,
    useNativeGlob: true,
  });

  if (!scanResult.ok) {
    reporter.error(
      new Error(`File discovery failed: ${scanResult.error.message}`)
    );
    return null;
  }

  reporter.info(
    `❯ Found ${scanResult.data.files.length} files in ${(performance.now() - tStart).toFixed(0)}ms`
  );
  reporter.debug(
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

export async function resolveRulesStep(
  config: NormalizedAnalyzerConfig,
  options: AnalyzeOptions,
  reporter: Reporter,
  registry?: RuleRegistry
): Promise<ResolvedRulesMap | null> {
  const tStart = performance.now();
  reporter.step('❯ Loading rules...');
  let effectiveConfig: NormalizedAnalyzerConfig = config;
  if (options.rule) {
    reporter.info(`Filtering analysis to single rule: ${options.rule}`);
    effectiveConfig = { ...config, rules: { [options.rule]: 'error' }, extends: [] };
  }
  const activeRegistry =
    registry && registry.size > 0 ? registry : createBuiltinRuleRegistry();
  const rulesResult = await resolveRules(effectiveConfig, process.cwd(), {
    registry: activeRegistry,
    readPresetFile: (filePath) => readFile(filePath, 'utf8'),
  });

  if (!rulesResult.ok) {
    reporter.error(
      new Error(`Rule resolution failed: ${rulesResult.error.message}`)
    );
    return null;
  }

  const enabledRules = getEnabledRules(rulesResult.data.rules);
  reporter.info(
    `❯ Loaded ${enabledRules.size} active rules in ${(performance.now() - tStart).toFixed(0)}ms`
  );
  reportAngularVersionGating(
    config.angularVersion,
    rulesResult.data.metadata.skippedByVersion,
    reporter
  );
  reporter.debug(
    `Rule resolution: ${(performance.now() - tStart).toFixed(2)}ms`
  );
  return enabledRules;
}
