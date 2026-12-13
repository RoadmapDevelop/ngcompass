/**
 * @fileoverview Deterministic, zero-I/O in-memory port adapters for unit tests (ARC-21).
 */
import type { CachePort, CachePortStats } from './cache-port.js';
import type {
  DirectoryEntry,
  FileStat,
  FileSystemPort,
} from './filesystem-port.js';
import type { GitPort } from './git-port.js';
import type { WorkerJobRequest, WorkerPort } from './worker-port.js';

export interface MemoryFileRecord {
  readonly content: string;
  readonly mtimeMs: number;
}

export interface MemoryFileSystemPort extends FileSystemPort {
  setFile(filePath: string, content: string, mtimeMs?: number): void;
  deleteFile(filePath: string): void;
  listAllFiles(): readonly string[];
}

function normalizeMemoryPath(filePath: string): string {
  const replaced = filePath.replace(/\\/g, '/').replace(/\/+/g, '/');
  if (replaced.length > 1 && replaced.endsWith('/')) {
    return replaced.slice(0, -1);
  }
  return replaced;
}

function recordDirectChild(
  entries: Map<string, DirectoryEntry>,
  remainder: string
): void {
  const slashIdx = remainder.indexOf('/');
  if (slashIdx === -1) {
    entries.set(remainder, {
      name: remainder,
      isFile: true,
      isDirectory: false,
    });
    return;
  }
  const dirName = remainder.slice(0, slashIdx);
  if (!entries.has(dirName)) {
    entries.set(dirName, { name: dirName, isFile: false, isDirectory: true });
  }
}

function listDirectChildren(
  files: ReadonlyMap<string, MemoryFileRecord>,
  dirPath: string
): DirectoryEntry[] {
  const normalizedDir = normalizeMemoryPath(dirPath);
  const prefix = normalizedDir === '/' ? '/' : `${normalizedDir}/`;
  const entries = new Map<string, DirectoryEntry>();

  for (const fullPath of files.keys()) {
    if (!fullPath.startsWith(prefix)) continue;
    const remainder = fullPath.slice(prefix.length);
    if (remainder) recordDirectChild(entries, remainder);
  }

  return Array.from(entries.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
}

function hasDirectory(
  files: ReadonlyMap<string, MemoryFileRecord>,
  dirPath: string
): boolean {
  const normalizedDir = normalizeMemoryPath(dirPath);
  const prefix = normalizedDir === '/' ? '/' : `${normalizedDir}/`;
  for (const fullPath of files.keys()) {
    if (fullPath.startsWith(prefix)) return true;
  }
  return false;
}

function seedMemoryFiles(
  initialFiles: Readonly<Record<string, string>>,
  defaultMtimeMs: number
): Map<string, MemoryFileRecord> {
  const files = new Map<string, MemoryFileRecord>();
  for (const [filePath, content] of Object.entries(initialFiles)) {
    files.set(normalizeMemoryPath(filePath), {
      content,
      mtimeMs: defaultMtimeMs,
    });
  }
  return files;
}

function readMemoryFile(
  files: ReadonlyMap<string, MemoryFileRecord>,
  filePath: string
): string {
  const record = files.get(normalizeMemoryPath(filePath));
  if (!record) {
    throw new Error(`ENOENT: no such file in memory filesystem: ${filePath}`);
  }
  return record.content;
}

function upsertMemoryFile(
  files: Map<string, MemoryFileRecord>,
  input: {
    readonly filePath: string;
    readonly content: string;
    readonly defaultMtimeMs: number;
    readonly mtimeMs?: number;
  }
): void {
  const key = normalizeMemoryPath(input.filePath);
  const prev = files.get(key);
  const nextMtime =
    input.mtimeMs ?? (prev ? prev.mtimeMs + 1 : input.defaultMtimeMs);
  files.set(key, { content: input.content, mtimeMs: nextMtime });
}

function statMemoryPath(
  files: ReadonlyMap<string, MemoryFileRecord>,
  filePath: string,
  defaultMtimeMs: number
): FileStat {
  const key = normalizeMemoryPath(filePath);
  const record = files.get(key);
  if (record) {
    return {
      size: Buffer.byteLength(record.content, 'utf8'),
      mtimeMs: record.mtimeMs,
      isFile: true,
      isDirectory: false,
    };
  }
  if (hasDirectory(files, key)) {
    return {
      size: 0,
      mtimeMs: defaultMtimeMs,
      isFile: false,
      isDirectory: true,
    };
  }
  throw new Error(`ENOENT: no such path in memory filesystem: ${filePath}`);
}

/**
 * Creates a deterministic in-memory FileSystemPort suitable for unit tests
 * across scanner, planner, engine, and reporters.
 */
export function createMemoryFileSystemPort(
  initialFiles: Readonly<Record<string, string>> = {},
  options: { readonly defaultMtimeMs?: number } = {}
): MemoryFileSystemPort {
  const defaultMtimeMs = options.defaultMtimeMs ?? 1_700_000_000_000;
  const files = seedMemoryFiles(initialFiles, defaultMtimeMs);

  const readFileSync = (filePath: string): string =>
    readMemoryFile(files, filePath);
  const writeFileSync = (filePath: string, content: string): void =>
    upsertMemoryFile(files, { filePath, content, defaultMtimeMs });
  const existsSync = (filePath: string): boolean => {
    const key = normalizeMemoryPath(filePath);
    return files.has(key) || hasDirectory(files, key);
  };

  return {
    setFile: (filePath, content, mtimeMs): void =>
      upsertMemoryFile(files, { filePath, content, defaultMtimeMs, mtimeMs }),
    deleteFile: (filePath): void => {
      files.delete(normalizeMemoryPath(filePath));
    },
    listAllFiles: (): readonly string[] => Array.from(files.keys()).sort(),
    readFile: async (filePath): Promise<string> => readFileSync(filePath),
    writeFile: async (filePath, content): Promise<void> =>
      writeFileSync(filePath, content),
    exists: async (filePath): Promise<boolean> => existsSync(filePath),
    stat: async (filePath): Promise<FileStat> =>
      statMemoryPath(files, filePath, defaultMtimeMs),
    readdir: async (dirPath): Promise<readonly string[]> =>
      listDirectChildren(files, dirPath).map((entry) => entry.name),
    readdirEntries: async (dirPath): Promise<readonly DirectoryEntry[]> =>
      listDirectChildren(files, dirPath),
    readFileSync,
    writeFileSync,
    existsSync,
  };
}

/**
 * Creates a deterministic in-memory CachePort backed by a Map.
 */
export function createMemoryCachePort<T = unknown>(): CachePort<T> {
  const store = new Map<string, T>();

  return {
    async get(key: string): Promise<T | undefined> {
      return store.get(key);
    },
    async set(key: string, value: T): Promise<void> {
      store.set(key, value);
    },
    async has(key: string): Promise<boolean> {
      return store.has(key);
    },
    async delete(key: string): Promise<void> {
      store.delete(key);
    },
    async clear(): Promise<void> {
      store.clear();
    },
    async getStats(): Promise<CachePortStats> {
      let size = 0;
      for (const value of store.values()) {
        try {
          size += Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8');
        } catch {
          size += 64;
        }
      }
      return { entries: store.size, size };
    },
    async flush(): Promise<void> {
      // No-op for in-memory cache port.
    },
  };
}

export interface MemoryGitPortConfig {
  readonly isRepo?: boolean;
  readonly files?: readonly string[];
  readonly headCommit?: string;
  readonly repositoryRoot?: string;
  readonly changedFiles?: readonly string[];
}

/**
 * Creates a deterministic in-memory GitPort for scanner and scope tests.
 */
export function createMemoryGitPort(config: MemoryGitPortConfig = {}): GitPort {
  const isRepo = config.isRepo ?? true;
  const files = config.files ?? [];

  return {
    async isRepository(_dir: string): Promise<boolean> {
      return isRepo;
    },
    async listFiles(_rootDir: string): Promise<readonly string[]> {
      return isRepo ? [...files] : [];
    },
    async getHeadCommit(_dir: string): Promise<string | undefined> {
      return isRepo ? config.headCommit : undefined;
    },
    async getRepositoryRoot(_dir: string): Promise<string | undefined> {
      return isRepo ? config.repositoryRoot : undefined;
    },
    async getChangedFiles(
      _dir: string,
      _sinceRef?: string
    ): Promise<readonly string[]> {
      return isRepo ? [...(config.changedFiles ?? [])] : [];
    },
  };
}

/**
 * Creates an in-process WorkerPort backed by a test handler function.
 */
export function createMemoryWorkerPort(
  handler: (request: WorkerJobRequest<unknown>) => Promise<unknown> | unknown
): WorkerPort {
  return {
    async run<TPayload = unknown, TResult = unknown>(
      request: WorkerJobRequest<TPayload>
    ): Promise<TResult> {
      if (request.signal?.aborted) {
        throw new Error('Worker job aborted before start');
      }
      return (await handler(request)) as TResult;
    },
    dispose(): void {
      // No-op for in-memory worker port.
    },
  };
}
