import fs from 'node:fs/promises';
import path from 'node:path';
import writeFileAtomic from 'write-file-atomic';
import { getDirectoryStats } from '../filesystem.js';
import {
  debug,
  type AsyncDriver,
  type DiskDriverConfig,
} from '../../../core/index.js';

const JSON_EXTENSION = '.json';

const listJsonKeys = (entries: string[]): string[] =>
  entries
    .filter((name) => name.endsWith(JSON_EXTENSION))
    .map((name) => name.slice(0, -JSON_EXTENSION.length));

const safeReadDir = async (dir: string): Promise<string[]> => {
  try {
    return await fs.readdir(dir);
  } catch {
    return [];
  }
};

const tryReadJsonFile = async (
  filePath: string
): Promise<string | undefined> => {
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch {
    return undefined;
  }
};

const tryUnlink = async (filePath: string): Promise<void> => {
  try {
    await fs.unlink(filePath);
  } catch {
    // Best-effort removal; entry may already be absent.
  }
};

interface AtomicDriverState {
  readonly cacheDir: string;
  catalog: Set<string> | null;
  catalogPromise: Promise<void> | null;
  catalogGeneration: number;
}

const getAtomicFilePath = (cacheDir: string, key: string): string =>
  path.join(cacheDir, `${key}${JSON_EXTENSION}`);

async function ensureAtomicDir(cacheDir: string): Promise<void> {
  try {
    await fs.mkdir(cacheDir, { recursive: true });
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? err.code : undefined;
    if (code !== 'EEXIST') {
      const message = err instanceof Error ? err.message : String(err);
      debug('cache', `Failed to create cache directory ${cacheDir}: ${message}`);
    }
  }
}

async function ensureAtomicCatalog(state: AtomicDriverState): Promise<void> {
  if (state.catalog) return;
  if (!state.catalogPromise) {
    const localGeneration = state.catalogGeneration;
    state.catalogPromise = (async () => {
      try {
        await ensureAtomicDir(state.cacheDir);
        const files = await safeReadDir(state.cacheDir);
        if (state.catalogGeneration === localGeneration) {
          state.catalog = new Set(listJsonKeys(files));
        }
      } finally {
        state.catalogPromise = null;
        if (!state.catalog) state.catalog = new Set();
      }
    })();
  }
  await state.catalogPromise;
}

async function readAtomicEntry<T>(
  state: AtomicDriverState,
  key: string
): Promise<T | undefined> {
  if (state.catalog && !state.catalog.has(key)) return undefined;
  const data = await tryReadJsonFile(getAtomicFilePath(state.cacheDir, key));
  if (data === undefined) {
    state.catalog?.delete(key);
    return undefined;
  }
  try {
    return JSON.parse(data) as T;
  } catch {
    state.catalog?.delete(key);
    return undefined;
  }
}

async function writeAtomicEntry<T>(
  state: AtomicDriverState,
  key: string,
  value: T
): Promise<void> {
  await ensureAtomicDir(state.cacheDir);
  await writeFileAtomic(getAtomicFilePath(state.cacheDir, key), JSON.stringify(value), {
    encoding: 'utf-8',
  });
  if (state.catalog || state.catalogPromise) {
    if (state.catalogPromise) await state.catalogPromise;
    state.catalog?.add(key);
  }
}

async function clearAtomicDir(state: AtomicDriverState): Promise<void> {
  try {
    await fs.rm(state.cacheDir, { recursive: true, force: true });
  } catch {
    // Best-effort directory cleanup before recreating cacheDir.
  }
  await ensureAtomicDir(state.cacheDir);
  state.catalogGeneration += 1;
  state.catalog = new Set();
}

export const createAtomicDriver = <T>(
  config: DiskDriverConfig
): AsyncDriver<T> => {
  const state: AtomicDriverState = {
    cacheDir: config.path,
    catalog: null,
    catalogPromise: null,
    catalogGeneration: 0,
  };

  return {
    get: (key) => readAtomicEntry<T>(state, key),
    set: (key, value) => writeAtomicEntry(state, key, value),
    has: async (key) => {
      await ensureAtomicCatalog(state);
      return state.catalog?.has(key) ?? false;
    },
    delete: async (key) => {
      await tryUnlink(getAtomicFilePath(state.cacheDir, key));
      if (state.catalog || state.catalogPromise) {
        if (state.catalogPromise) await state.catalogPromise;
        state.catalog?.delete(key);
      }
    },
    clear: () => clearAtomicDir(state),
    getStats: async () => getDirectoryStats(state.cacheDir),
  };
};
