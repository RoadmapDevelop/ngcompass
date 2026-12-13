import { describe, it, expect } from 'vitest';
import { createCacheContext } from '../../../../src/infrastructure/cache/runtime/context.js';
import { CACHE_VERSION } from '../../../../src/infrastructure/cache/constants.js';

describe('CacheContext', () => {
  it('creates a fully initialized CacheContext', () => {
    const ctx = createCacheContext();

    expect(ctx.sources).toBeDefined();
    expect(ctx.asts).toBeDefined();
    expect(ctx.results).toBeDefined();
    expect(ctx.configs).toBeDefined();
    expect(ctx.metas).toBeDefined();
    expect(ctx.plans).toBeDefined();
    expect(ctx.files).toBeDefined();
    expect(ctx.analysis).toBeDefined();

    expect(typeof ctx.computeHash).toBe('function');
    expect(typeof ctx.prune).toBe('function');
  });

  it('createCacheContext returns independent isolated instances', () => {
    const ctx1 = createCacheContext();
    const ctx2 = createCacheContext();

    expect(ctx1).not.toBe(ctx2);
  });

  it('getCachePath resolves the correct path', () => {
    const customPath = '/custom/cache/dir';
    const ctx = createCacheContext({ disk: { path: customPath } });

    expect(ctx.getCachePath()).toBe(customPath);
  });

  it('getInfo returns unified driver stats', async () => {
    const ctx = createCacheContext();
    const info = await ctx.getInfo();

    expect(info.version).toBe(CACHE_VERSION);
    expect(info.totalSize).toBeDefined();
    expect(info.ast.l1.maxEntries).toBe(200);
    expect(info.ast.l1.entries).toBe(0);
    expect(info.results.entries).toBe(0);
  });

  it('clearAllDrivers behaves gracefully on fresh context', async () => {
    const ctx = createCacheContext();

    await expect(ctx.clear()).resolves.not.toThrow();
  });
});
