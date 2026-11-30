import { computeDefaultHash as computeHash } from './default-hasher.js';
import {
  createMemoryFileSystemPort,
  debug,
  stableSerialize,
  type FileSystemPort,
  type ResolvedRule,
  type CacheKeyContext,
  type MetaCache,
} from '../../../core/index.js';

import type { TaskInputs } from '../models/index.js';

const HASH_BATCH_SIZE = 500;

export interface WarmupHashCacheInput {
  readonly filePaths: ReadonlyArray<string>;
  readonly metaCache: MetaCache;
  readonly hashCache: Map<string, string>;
  readonly fs?: FileSystemPort;
}

async function warmupSingleFileHash(
  filePath: string,
  input: WarmupHashCacheInput,
  fs: FileSystemPort
): Promise<void> {
  if (input.hashCache.has(filePath)) return;
  try {
    const stats = await fs.stat(filePath);
    const cachedMeta = await input.metaCache.get(filePath);
    if (
      cachedMeta &&
      cachedMeta.mtime === stats.mtimeMs &&
      cachedMeta.size === stats.size
    ) {
      input.hashCache.set(filePath, cachedMeta.hash);
      return;
    }
    const hash = await hashFile(filePath, undefined, fs);
    input.hashCache.set(filePath, hash);
    await input.metaCache.set(filePath, {
      mtime: stats.mtimeMs,
      size: stats.size,
      hash,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    debug('planner', `Hash cache warmup skipped ${filePath}: ${message}`);
  }
}

export const warmupHashCache = async (
  input: WarmupHashCacheInput
): Promise<void> => {
  const fs = input.fs ?? createMemoryFileSystemPort();
  for (let i = 0; i < input.filePaths.length; i += HASH_BATCH_SIZE) {
    const batch = input.filePaths.slice(i, i + HASH_BATCH_SIZE);
    await Promise.all(
      batch.map((filePath) => warmupSingleFileHash(filePath, input, fs))
    );
  }
  if (input.metaCache.flush) await input.metaCache.flush();
};

export const hashFile = async (
  filePath: string,
  cache?: Map<string, string>,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string> => {
  const cached = cache?.get(filePath);
  if (cached) return cached;

  try {
    const content = await fs.readFile(filePath);
    const hash = computeHash(content);
    cache?.set(filePath, hash);
    return hash;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    debug('planner', `Failed to hash file: ${filePath}. Error: ${message}`);
    return '';
  }
};

export const hashFiles = async (
  filePaths: ReadonlyArray<string>,
  cache?: Map<string, string>,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string> => {
  if (filePaths.length === 0) return '';
  const entries = await Promise.all(
    filePaths.map(async (p) => `${p}:${await hashFile(p, cache, fs)}`)
  );
  entries.sort();
  return computeHash(entries.join('|'));
};

export const hashFileStats = async (
  filePath: string,
  fs: FileSystemPort = createMemoryFileSystemPort()
): Promise<string> => {
  try {
    const stats = await fs.stat(filePath);
    return computeHash(`${filePath}::${stats.size}::${stats.mtimeMs}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    debug('planner', `Failed to stat file: ${filePath}. Error: ${message}`);
    return '';
  }
};

export const hashRules = (rules: ReadonlyArray<ResolvedRule>): string => {
  const rulesData = rules
    .map((rule) => ({
      name: rule.name,
      severity: rule.severity,
      options: rule.options,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return computeHash(stableSerialize(rulesData));
};

export const calculateFileHash = (
  inputs: TaskInputs,
  applicableRules: ReadonlyArray<ResolvedRule>
): string => {
  const parts: string[] = [];
  parts.push(inputs.typescript.hash);
  if (inputs.template) parts.push(inputs.template.hash);
  if (inputs.styles) {
    const styleHashes = inputs.styles.map((s) => s.hash).sort();
    parts.push(...styleHashes);
  }
  if (inputs.spec) parts.push(inputs.spec.hash);
  parts.push(hashRules(applicableRules));
  return computeHash(parts.join('::'));
};

export const hashTaskInputs = async (inputs: TaskInputs): Promise<string> => {
  const filePaths: string[] = [inputs.typescript.path];
  if (inputs.template) filePaths.push(inputs.template.path);
  if (inputs.styles) filePaths.push(...inputs.styles.map((s) => s.path));
  if (inputs.spec) filePaths.push(inputs.spec.path);
  return hashFiles(filePaths);
};

export interface CalculateTaskIdInput {
  readonly ruleName: string;
  readonly inputs: TaskInputs;
  readonly options: Readonly<Record<string, unknown>>;
  readonly ctx?: CacheKeyContext;
}

export interface CalculateGlobalHashInput {
  readonly files: ReadonlyArray<string>;
  readonly rules: ReadonlyMap<string, ResolvedRule>;
  readonly hashCache: Map<string, string>;
  readonly ctx?: CacheKeyContext;
  readonly fs?: FileSystemPort;
}

function appendTaskContextParts(parts: string[], ctx: CacheKeyContext): void {
  parts.push(ctx.toolVersion, ctx.ruleRegistryHash);
  if (ctx.parserVersion) parts.push(`parser:${ctx.parserVersion}`);
  if (ctx.frameworkAdapterId) parts.push(`adapter:${ctx.frameworkAdapterId}`);
  if (ctx.frameworkAdapterVersion) {
    parts.push(`adapterVersion:${ctx.frameworkAdapterVersion}`);
  }
  if (ctx.projectConfigHash) {
    parts.push(`projectConfig:${ctx.projectConfigHash}`);
  }
}

function appendGlobalContextParts(parts: string[], ctx: CacheKeyContext): void {
  parts.push(
    `tool:${ctx.toolVersion}`,
    `parser:${ctx.parserVersion}`,
    `registry:${ctx.ruleRegistryHash}`,
    `platform:${ctx.platform}`
  );
  if (ctx.frameworkAdapterId) parts.push(`adapter:${ctx.frameworkAdapterId}`);
  if (ctx.frameworkAdapterVersion) {
    parts.push(`adapterVersion:${ctx.frameworkAdapterVersion}`);
  }
  if (ctx.projectId) parts.push(`project:${ctx.projectId}`);
  if (ctx.projectConfigHash) {
    parts.push(`projectConfig:${ctx.projectConfigHash}`);
  }
}

export const calculateTaskId = (input: CalculateTaskIdInput): string => {
  const { ruleName, inputs, options, ctx } = input;
  const parts: string[] = [];
  if (ctx) appendTaskContextParts(parts, ctx);
  parts.push(ruleName, inputs.typescript.path, inputs.typescript.hash);
  if (inputs.template) parts.push(inputs.template.hash);
  if (inputs.styles?.length) {
    parts.push(inputs.styles.map((s) => s.hash).sort().join('::'));
  }
  if (inputs.spec) parts.push(inputs.spec.hash);
  parts.push(stableSerialize(options));
  return computeHash(parts.join('::'));
};

export const calculateGlobalHash = async (
  input: CalculateGlobalHashInput
): Promise<string> => {
  const fs = input.fs ?? createMemoryFileSystemPort();
  const fileEntries: string[] = [];
  for (let i = 0; i < input.files.length; i += HASH_BATCH_SIZE) {
    const batch = input.files.slice(i, i + HASH_BATCH_SIZE);
    const batchEntries = await Promise.all(
      batch.map(
        async (f) =>
          `${f}:${input.hashCache.get(f) ?? (await hashFile(f, input.hashCache, fs))}`
      )
    );
    fileEntries.push(...batchEntries);
  }
  fileEntries.sort();

  const parts: string[] = [
    ...fileEntries,
    hashRules(Array.from(input.rules.values())),
  ];
  if (input.ctx) appendGlobalContextParts(parts, input.ctx);

  return computeHash(parts.join('||'));
};
