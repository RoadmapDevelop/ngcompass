import fs from 'node:fs/promises';
import path from 'node:path';
import v8 from 'node:v8';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import writeFileAtomic from 'write-file-atomic';
import { debug, type AsyncDriver, type DriverStats } from '../../../core/index.js';

const PACK_SUFFIX = '.pack';
const CACHE_GZIP_LEVEL = zlib.constants.Z_DEFAULT_COMPRESSION;

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

interface PackedDriverState<T> {
  readonly filePath: string;
  readonly map: Map<string, T>;
  loaded: boolean;
}

async function ensurePackedLoaded<T>(
  state: PackedDriverState<T>
): Promise<void> {
  if (state.loaded) return;
  state.loaded = true;
  try {
    const buf = await fs.readFile(state.filePath);
    const restored = v8.deserialize(await gunzip(buf)) as Map<string, T>;
    for (const [k, v] of restored) state.map.set(k, v);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? err.code : undefined;
    if (code !== 'ENOENT') {
      const message = err instanceof Error ? err.message : String(err);
      debug('cache', `Ignoring unreadable packed cache ${state.filePath}: ${message}`);
    }
  }
}

async function savePackedState<T>(state: PackedDriverState<T>): Promise<void> {
  await fs.mkdir(path.dirname(state.filePath), { recursive: true });
  const compressed = await gzip(v8.serialize(state.map), {
    level: CACHE_GZIP_LEVEL,
  });
  await writeFileAtomic(state.filePath, compressed);
}

async function readPackedStats<T>(
  state: PackedDriverState<T>
): Promise<DriverStats> {
  await ensurePackedLoaded(state);
  let size = 0;
  try {
    size = (await fs.stat(state.filePath)).size;
  } catch {
    // Pack file does not exist yet; report zero bytes.
  }
  return { entries: state.map.size, size };
}

async function clearPackedState<T>(state: PackedDriverState<T>): Promise<void> {
  state.map.clear();
  state.loaded = true;
  try {
    await fs.unlink(state.filePath);
  } catch {
    // Ignore ENOENT when clearing an uninitialized pack file.
  }
}

export const createPackedFileDriver = <T>(config: {
  path: string;
}): AsyncDriver<T> & {
  bulkSet(entries: ReadonlyArray<readonly [string, T]>): Promise<void>;
} => {
  const state: PackedDriverState<T> = {
    filePath: config.path + PACK_SUFFIX,
    map: new Map<string, T>(),
    loaded: false,
  };

  return {
    get: async (key) => {
      await ensurePackedLoaded(state);
      return state.map.get(key);
    },
    set: async (key, value) => {
      await ensurePackedLoaded(state);
      state.map.set(key, value);
      await savePackedState(state);
    },
    has: async (key) => {
      await ensurePackedLoaded(state);
      return state.map.has(key);
    },
    delete: async (key) => {
      await ensurePackedLoaded(state);
      state.map.delete(key);
      await savePackedState(state);
    },
    clear: () => clearPackedState(state),
    getStats: () => readPackedStats(state),
    bulkSet: async (entries) => {
      await ensurePackedLoaded(state);
      for (const [k, v] of entries) state.map.set(k, v);
      await savePackedState(state);
    },
  };
};
