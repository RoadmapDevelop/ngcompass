import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDiskCachePortAdapter,
  createMemoryCachePortAdapter,
  createNodeFileSystemPort,
  createNodeGitPort,
} from '../../../../src/infrastructure/index.js';

describe('Node infrastructure port adapters (ARC-21)', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'ngcompass-node-ports-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('reads, writes, stats, and lists files through Node FileSystemPort', async () => {
    const fsPort = createNodeFileSystemPort();
    const targetFile = path.join(tempDir, 'nested', 'sample.ts');

    expect(await fsPort.exists(targetFile)).toBe(false);
    await fsPort.writeFile(targetFile, 'export const value = 1;');
    expect(await fsPort.exists(targetFile)).toBe(true);
    expect(fsPort.existsSync?.(targetFile)).toBe(true);
    expect(await fsPort.readFile(targetFile)).toBe('export const value = 1;');
    expect(fsPort.readFileSync?.(targetFile)).toBe('export const value = 1;');

    const stat = await fsPort.stat(targetFile);
    expect(stat.isFile).toBe(true);
    expect(stat.size).toBe(23);

    const names = await fsPort.readdir(path.join(tempDir, 'nested'));
    expect(names).toEqual(['sample.ts']);

    const entries = await fsPort.readdirEntries?.(path.join(tempDir, 'nested'));
    expect(entries).toEqual([
      { name: 'sample.ts', isFile: true, isDirectory: false },
    ]);
  });

  it('persists and retrieves values via Memory and Disk CachePort adapters', async () => {
    const memoryPort = createMemoryCachePortAdapter<{ ok: boolean }>();
    await memoryPort.set('k1', { ok: true });
    expect(await memoryPort.get('k1')).toEqual({ ok: true });
    expect(await memoryPort.has('k1')).toBe(true);
    await memoryPort.delete('k1');
    expect(await memoryPort.has('k1')).toBe(false);

    const diskDir = path.join(tempDir, 'disk-cache');
    const diskPort = createDiskCachePortAdapter<{ v: number }>({
      path: diskDir,
    });
    await diskPort.set('entry-1', { v: 99 });
    expect(await diskPort.has('entry-1')).toBe(true);
    expect(await diskPort.get('entry-1')).toEqual({ v: 99 });
    await diskPort.clear();
    expect(await diskPort.has('entry-1')).toBe(false);
  });

  it('reports non-git temp directories cleanly via Node GitPort', async () => {
    const gitPort = createNodeGitPort();
    expect(await gitPort.isRepository(tempDir)).toBe(false);
    expect(await gitPort.listFiles(tempDir)).toEqual([]);
    expect(await gitPort.getHeadCommit(tempDir)).toBeUndefined();
  });
});
