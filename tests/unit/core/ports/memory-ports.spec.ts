import { describe, expect, it } from 'vitest';
import {
  createMemoryCachePort,
  createMemoryFileSystemPort,
  createMemoryGitPort,
  createMemoryWorkerPort,
} from '../../../../src/core/ports/index.js';

describe('Core in-memory ports (ARC-21)', () => {
  it('supports async and sync filesystem operations with normalized paths', async () => {
    const fs = createMemoryFileSystemPort({
      '/repo/src/app.component.ts': 'export class AppComponent {}',
      '/repo/src/app.component.html': '<h1>Hello</h1>',
    });

    expect(await fs.exists('/repo/src/app.component.ts')).toBe(true);
    expect(await fs.exists('/repo/src')).toBe(true);
    expect(fs.existsSync?.('\\repo\\src\\app.component.ts')).toBe(true);
    expect(await fs.readFile('/repo/src/app.component.ts')).toBe(
      'export class AppComponent {}'
    );
    expect(await fs.readdir('/repo/src')).toEqual([
      'app.component.html',
      'app.component.ts',
    ]);

    const stat = await fs.stat('/repo/src/app.component.ts');
    expect(stat.isFile).toBe(true);
    expect(stat.size).toBeGreaterThan(0);

    await fs.writeFile('/repo/src/app.component.scss', '.root { color: red; }');
    expect(fs.readFileSync?.('/repo/src/app.component.scss')).toBe(
      '.root { color: red; }'
    );
    expect(fs.listAllFiles()).toHaveLength(3);
  });

  it('supports CachePort CRUD, stats, and clear', async () => {
    const cache = createMemoryCachePort<{ count: number }>();

    expect(await cache.has('a')).toBe(false);
    await cache.set('a', { count: 42 });
    expect(await cache.has('a')).toBe(true);
    expect(await cache.get('a')).toEqual({ count: 42 });

    const stats = await cache.getStats?.();
    expect(stats?.entries).toBe(1);
    expect(stats?.size).toBeGreaterThan(0);

    await cache.delete('a');
    expect(await cache.get('a')).toBeUndefined();
    await cache.set('b', { count: 1 });
    await cache.clear();
    expect(await cache.has('b')).toBe(false);
  });

  it('supports GitPort repository queries and non-repo fallback', async () => {
    const git = createMemoryGitPort({
      isRepo: true,
      files: ['/repo/src/a.ts', '/repo/src/b.ts'],
      headCommit: 'abc123',
      repositoryRoot: '/repo',
      changedFiles: ['/repo/src/a.ts'],
    });

    expect(await git.isRepository('/repo')).toBe(true);
    expect(await git.listFiles('/repo')).toEqual([
      '/repo/src/a.ts',
      '/repo/src/b.ts',
    ]);
    expect(await git.getHeadCommit('/repo')).toBe('abc123');
    expect(await git.getRepositoryRoot('/repo')).toBe('/repo');
    expect(await git.getChangedFiles?.('/repo')).toEqual(['/repo/src/a.ts']);

    const nonRepo = createMemoryGitPort({ isRepo: false });
    expect(await nonRepo.isRepository('/tmp')).toBe(false);
    expect(await nonRepo.listFiles('/tmp')).toEqual([]);
  });

  it('supports WorkerPort execution and AbortSignal cancellation', async () => {
    const worker = createMemoryWorkerPort(({ payload }) => ({
      doubled: (payload as { n: number }).n * 2,
    }));

    const result = await worker.run<{ n: number }, { doubled: number }>({
      workerPath: 'fake-worker.js',
      payload: { n: 21 },
    });
    expect(result).toEqual({ doubled: 42 });

    const controller = new AbortController();
    controller.abort();
    await expect(
      worker.run({
        workerPath: 'fake-worker.js',
        payload: { n: 1 },
        signal: controller.signal,
      })
    ).rejects.toThrow(/aborted/i);
  });
});
