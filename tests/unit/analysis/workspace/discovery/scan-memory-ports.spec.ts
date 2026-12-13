import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createMemoryFileSystemPort,
  createMemoryGitPort,
} from '../../../../../src/core/index.js';
import { scan } from '../../../../../src/analysis/workspace/discovery/scan.js';

describe('scan() with in-memory FileSystemPort and GitPort (ARC-21)', () => {
  it('discovers files via in-memory GitPort and applies .gitignore via FileSystemPort', async () => {
    const rootDir = path.resolve('virtual-git-workspace');
    const appTs = path.join(rootDir, 'src', 'app.component.ts');
    const appHtml = path.join(rootDir, 'src', 'app.component.html');
    const ignoredTs = path.join(rootDir, 'src', 'generated.ts');

    const fs = createMemoryFileSystemPort({
      [appTs]: 'export class AppComponent {}',
      [appHtml]: '<h1>Hi</h1>',
      [ignoredTs]: 'export const generated = true;',
      [path.join(rootDir, '.gitignore')]: 'src/generated.ts\n',
    });
    const git = createMemoryGitPort({
      isRepo: true,
      files: [appTs, appHtml, ignoredTs],
      headCommit: 'deadbeef',
      repositoryRoot: rootDir,
    });

    const result = await scan({
      rootDir,
      include: ['**/*.ts', '**/*.html'],
      exclude: [],
      respectGitignore: true,
      fs,
      git,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.files).toEqual([appTs, appHtml]);
    expect(result.data.stats.totalFiles).toBe(2);
    expect(result.data.stats.totalSize).toBeGreaterThan(0);
  });

  it('walks non-git workspaces and merges tsconfig.json patterns using in-memory FileSystemPort', async () => {
    const rootDir = path.resolve('virtual-nongit-workspace');
    const appTs = path.join(rootDir, 'src', 'app.component.ts');
    const excludedTs = path.join(rootDir, 'src', 'skip.ts');
    const tsconfigPath = path.join(rootDir, 'tsconfig.json');

    const fs = createMemoryFileSystemPort({
      [appTs]: 'export class AppComponent {}',
      [excludedTs]: 'export const skipped = true;',
      [tsconfigPath]: JSON.stringify({
        include: ['src/**/*.ts'],
        exclude: ['src/skip.ts'],
      }),
    });
    const git = createMemoryGitPort({ isRepo: false });

    const result = await scan({
      rootDir,
      include: ['**/*.ts'],
      exclude: [],
      respectGitignore: false,
      tsConfigPath: tsconfigPath,
      fs,
      git,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.files).toEqual([appTs]);
  });
});
