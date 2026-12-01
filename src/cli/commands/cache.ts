import { CacheContext, createRuntimeCache } from '../../infrastructure/index.js';
import { Command } from 'commander';
import { getCacheReporter } from '../../reporters/index.js';
import {
  resolveConfig,
  exitWithError,
  printError,
} from '../../application/index.js';
import pc from 'picocolors';
import process from 'node:process';

type CacheClearType = 'ast' | 'config' | 'results' | 'all';
const CACHE_CLEAR_TYPES: readonly CacheClearType[] = [
  'ast',
  'config',
  'results',
  'all',
];
const CACHE_CLEAR_TYPE_VALUES = new Set<string>(CACHE_CLEAR_TYPES);

const isCacheClearType = (value: string): value is CacheClearType => {
  return CACHE_CLEAR_TYPE_VALUES.has(value);
};

function parseCacheClearType(value: string): CacheClearType {
  if (isCacheClearType(value)) {
    return value;
  }

  printError(
    `Invalid cache type: ${value}. Must be one of: ${CACHE_CLEAR_TYPES.join(', ')}`
  );
  return exitWithError();
}

async function executeCacheClear(
  cache: CacheContext,
  options: { type: string; profile?: string }
): Promise<void> {
  const type = parseCacheClearType(options.type);
  const reporter = getCacheReporter();
  process.stdout.write(pc.dim('  › Clearing cache...\n'));

  try {
    const activeCache = await resolveRuntimeCache(cache, {
      profile: options.profile,
      allowDisabled: true,
    });

    if (type === 'all') {
      await activeCache.clear();
    } else {
      await activeCache.clearType(type);
    }
    reporter.renderClearResult(type);
  } catch (err) {
    printError('Error clearing cache', err);
    exitWithError();
  }
}

async function executeCacheInfo(
  cache: CacheContext,
  options: { profile?: string }
): Promise<void> {
  const reporter = getCacheReporter();
  try {
    const activeCache = await resolveRuntimeCache(cache, {
      profile: options.profile,
      allowDisabled: true,
    });
    const info = await activeCache.getInfo();
    reporter.renderCacheInfo(info);
  } catch (err) {
    printError('Error getting cache info', err);
    exitWithError();
  }
}

async function executeCachePath(
  cache: CacheContext,
  options: { profile?: string }
): Promise<void> {
  const activeCache = await resolveRuntimeCache(cache, {
    profile: options.profile,
    allowDisabled: true,
  });
  process.stdout.write(`${activeCache.getCachePath()}\n`);
}

function registerCacheClearSubcommand(
  cacheCmd: Command,
  cache: CacheContext
): void {
  cacheCmd
    .command('clear')
    .description('Clear cached data for one cache type or all cache types')
    .option(
      '-p, --profile <name>',
      'Configuration profile used to resolve cache settings'
    )
    .option(
      '--type <type>',
      'Cache type to clear: ast | config | results | all',
      'all'
    )
    .action((options: { type: string; profile?: string }) =>
      executeCacheClear(cache, options)
    );
}

function registerCacheInfoSubcommand(
  cacheCmd: Command,
  cache: CacheContext
): void {
  cacheCmd
    .command('info')
    .description('Show cache status, size, and usage details')
    .option(
      '-p, --profile <name>',
      'Configuration profile used to resolve cache settings'
    )
    .action((options: { profile?: string }) => executeCacheInfo(cache, options));
}

function registerCachePathSubcommand(
  cacheCmd: Command,
  cache: CacheContext
): void {
  cacheCmd
    .command('path')
    .description('Print the resolved cache directory path')
    .option(
      '-p, --profile <name>',
      'Configuration profile used to resolve cache settings'
    )
    .action((options: { profile?: string }) => executeCachePath(cache, options));
}

export function registerCacheCommand(
  program: Command,
  cache: CacheContext
): void {
  const cacheCmd = program
    .command('cache')
    .description('Inspect and manage analysis cache data');

  registerCacheClearSubcommand(cacheCmd, cache);
  registerCacheInfoSubcommand(cacheCmd, cache);
  registerCachePathSubcommand(cacheCmd, cache);
}

async function resolveRuntimeCache(
  fallbackCache: CacheContext,
  options: { profile?: string; allowDisabled?: boolean; cwd?: string } = {}
): Promise<CacheContext> {
  const cwd = options.cwd ?? process.cwd();

  try {
    const configResult = await resolveConfig({
      profile: options.profile,
      cache: fallbackCache,
      cwd,
    });

    if (!configResult.report.valid || !configResult.config) {
      return fallbackCache;
    }

    return (
      createRuntimeCache(configResult.config, cwd, {
        allowDisabled: options.allowDisabled,
      }) ?? fallbackCache
    );
  } catch (error: unknown) {
    printError(
      'Unable to resolve cache configuration; using default cache',
      error
    );
    return fallbackCache;
  }
}
