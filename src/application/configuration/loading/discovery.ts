import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
import { lilconfig } from 'lilconfig';
import { debug, time, timeEnd } from '../../../core/index.js';
import type { ConfigDiscoveryResult } from '../models/index.js';
import { sha1Hex } from '../hashing.js';

const MODULE_NAME = 'ngcompass';

const SEARCH_PLACES = [
  `${MODULE_NAME}.config.ts`,
  `${MODULE_NAME}.config.js`,
  `${MODULE_NAME}.config.mjs`,
  `${MODULE_NAME}.config.cjs`,
  `${MODULE_NAME}.config.json`,
  `.${MODULE_NAME}rc`,
  `.${MODULE_NAME}rc.json`,
  'package.json',
];

function resolveDefineConfigEntry(): string {
  const currentFile = fileURLToPath(import.meta.url);
  const currentDir = path.dirname(currentFile);
  const siblingIndex = path.join(currentDir, 'index.js');
  if (
    fs.existsSync(siblingIndex) &&
    path.basename(currentFile) !== 'discovery.ts'
  ) {
    return siblingIndex;
  }
  const devDefineConfig = fileURLToPath(
    new URL('../define-config.ts', import.meta.url)
  );
  if (fs.existsSync(devDefineConfig)) {
    return devDefineConfig;
  }
  return fileURLToPath(new URL('../define-config.js', import.meta.url));
}

function jitiLoader(filepath: string): Promise<unknown> {
  const configPackageEntry = resolveDefineConfigEntry();
  const jiti = createJiti(filepath, {
    alias: {
      '@ngcompass/config': configPackageEntry,
      ngcompass: configPackageEntry,
    },
  });
  return jiti.import(filepath).then((mod: unknown) => {
    if (mod && typeof mod === 'object' && 'default' in mod) {
      return (mod as { default: unknown }).default ?? mod;
    }
    return mod;
  });
}

function jsonLoader(_filepath: string, content: string): unknown {
  return JSON.parse(content.replace(/^\uFEFF/, ''));
}

function createConfigExplorer() {
  return lilconfig(MODULE_NAME, {
    searchPlaces: SEARCH_PLACES,
    loaders: {
      '.ts': jitiLoader,
      '.js': jitiLoader,
      '.mjs': jitiLoader,
      '.cjs': jitiLoader,
      '.json': jsonLoader,
      noExt: jsonLoader,
    },
  });
}

function readConfigContentWithHash(filepath: string): {
  readonly content: string;
  readonly contentHash: string;
} {
  time('content-hash');
  try {
    const content = fs.readFileSync(filepath, 'utf-8');
    const contentHash = sha1Hex(content);
    const hashTime = timeEnd('content-hash');
    debug(
      'discovery',
      `Content hash: ${contentHash.substring(0, 8)}... (${hashTime.toFixed(1)}ms)`
    );
    return { content, contentHash };
  } catch (err) {
    timeEnd('content-hash');
    const message = err instanceof Error ? err.message : String(err);
    debug('discovery', `Failed to re-read config file for hashing: ${message}`);
    return { content: '', contentHash: '' };
  }
}

export async function findAndLoadConfig(
  cwd: string
): Promise<ConfigDiscoveryResult | null> {
  time('config-discovery');
  debug('discovery', `Searching for config in: ${cwd}`);

  const result = await createConfigExplorer().search(cwd);
  if (!result) {
    debug('discovery', 'No config file found');
    timeEnd('config-discovery');
    return null;
  }

  debug('discovery', `Found config: ${result.filepath}`);
  const { content, contentHash } = readConfigContentWithHash(result.filepath);
  const discoveryTime = timeEnd('config-discovery');
  debug('discovery', `Discovery complete: ${discoveryTime.toFixed(1)}ms`);

  return {
    config: result.config,
    filepath: result.filepath,
    content,
    contentHash,
    isEmpty: result.isEmpty,
  };
}
