import fs from 'node:fs/promises';
import path from 'node:path';
import writeFileAtomic from 'write-file-atomic';
import { debug } from '../../../core/index.js';
import type {
  AsyncDriver,
  DiskDriverConfig,
  DriverStats,
} from '../../../core/index.js';

const META_FILENAME = 'meta.json';
const DEBOUNCE_MS = 2000;

interface JsonFileDriverState<T> {
  readonly dirPath: string;
  readonly filePath: string;
  cache: Map<string, T> | null;
  loadPromise: Promise<void> | null;
  saveTimeout: NodeJS.Timeout | null;
  savePromise: Promise<void> | null;
}

async function loadJsonFileState<T>(
  state: JsonFileDriverState<T>
): Promise<void> {
  if (state.cache) return;
  if (state.loadPromise) return state.loadPromise;

  state.loadPromise = (async () => {
    try {
      await fs.mkdir(state.dirPath, { recursive: true });
      const content = await fs.readFile(state.filePath, 'utf-8');
      const data: unknown = JSON.parse(content);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        state.cache = new Map(Object.entries(data as Record<string, T>));
      } else {
        debug('cache', `Discarding non-object meta payload at ${state.filePath}`);
        state.cache = new Map();
      }
    } catch {
      state.cache = new Map();
    } finally {
      state.loadPromise = null;
    }
  })();

  return state.loadPromise;
}

async function flushJsonFileState<T>(
  state: JsonFileDriverState<T>
): Promise<void> {
  if (state.saveTimeout) {
    clearTimeout(state.saveTimeout);
    state.saveTimeout = null;
  }
  if (!state.cache) return;
  if (state.savePromise) await state.savePromise;

  const snapshot = state.cache;
  state.savePromise = (async () => {
    try {
      await fs.mkdir(state.dirPath, { recursive: true });
      await writeFileAtomic(
        state.filePath,
        JSON.stringify(Object.fromEntries(snapshot))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      debug('cache', `Failed to flush metadata cache to ${state.filePath}: ${msg}`);
    } finally {
      state.savePromise = null;
    }
  })();

  await state.savePromise;
}

function scheduleJsonFileSave<T>(state: JsonFileDriverState<T>): void {
  if (state.saveTimeout) return;
  state.saveTimeout = setTimeout(() => {
    state.saveTimeout = null;
    void flushJsonFileState(state);
  }, DEBOUNCE_MS);
  state.saveTimeout.unref();
}

async function clearJsonFileState<T>(
  state: JsonFileDriverState<T>
): Promise<void> {
  if (state.saveTimeout) {
    clearTimeout(state.saveTimeout);
    state.saveTimeout = null;
  }
  state.cache = new Map();
  try {
    await fs.unlink(state.filePath);
  } catch {
    // Ignore ENOENT when clearing a file that was never persisted.
  }
}

export const createJsonFileDriver = <T>(
  config: DiskDriverConfig
): AsyncDriver<T> & { flush: () => Promise<void> } => {
  const state: JsonFileDriverState<T> = {
    dirPath: config.path,
    filePath: path.join(config.path, META_FILENAME),
    cache: null,
    loadPromise: null,
    saveTimeout: null,
    savePromise: null,
  };

  return {
    get: async (key) => {
      await loadJsonFileState(state);
      return state.cache?.get(key);
    },
    set: async (key, value) => {
      await loadJsonFileState(state);
      state.cache?.set(key, value);
      scheduleJsonFileSave(state);
    },
    has: async (key) => {
      await loadJsonFileState(state);
      return state.cache?.has(key) ?? false;
    },
    delete: async (key) => {
      await loadJsonFileState(state);
      if (state.cache?.delete(key)) scheduleJsonFileSave(state);
    },
    clear: () => clearJsonFileState(state),
    getStats: async (): Promise<DriverStats> => {
      await loadJsonFileState(state);
      return { entries: state.cache?.size ?? 0, size: 0 };
    },
    flush: () => flushJsonFileState(state),
  };
};
