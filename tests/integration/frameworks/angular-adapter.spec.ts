/**
 * @fileoverview Integration tests for ARC-08 angularAdapter workspace detection
 * and project loading across standalone, NgModule, and monorepo fixtures.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Workspace } from '../../../packages/common/src/index.js';
import { angularAdapter } from '../../../packages/engine/src/index.js';
import { FIXTURES_ROOT } from '../../contract/harness/workspace-sandbox.js';

async function walkFiles(dir: string, root: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full, root)));
    } else {
      results.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
  return results.sort();
}

async function createDiskWorkspace(rootDir: string): Promise<Workspace> {
  const files = await walkFiles(rootDir, rootDir);
  return {
    root: rootDir,
    files,
    async readFile(relativePath: string): Promise<string | undefined> {
      try {
        return await fs.readFile(path.join(rootDir, relativePath), 'utf8');
      } catch {
        return undefined;
      }
    },
    async exists(relativePath: string): Promise<boolean> {
      try {
        await fs.access(path.join(rootDir, relativePath));
        return true;
      } catch {
        return false;
      }
    },
  };
}

function createMemoryWorkspace(
  root: string,
  fileMap: Readonly<Record<string, string>>
): Workspace {
  return {
    root,
    files: Object.keys(fileMap).sort(),
    readFile: async (rel) => fileMap[rel],
    exists: async (rel) => rel in fileMap,
  };
}

describe('ARC-08 angularAdapter Workspace Detection & Project Loading', () => {
  it('detects and loads the standalone-app characterization fixture', async () => {
    const workspace = await createDiskWorkspace(
      path.join(FIXTURES_ROOT, 'standalone-app')
    );

    const detection = await angularAdapter.detect(workspace);
    expect(detection.detected).toBe(true);
    expect(detection.adapterId).toBe('angular');
    expect(detection.projects).toHaveLength(1);
    expect(detection.projects[0]?.projectId).toBe('standalone-app');
    expect(detection.projects[0]?.configHash).toMatch(/^[0-9a-f]{16}$/);

    const project = await angularAdapter.loadProject(
      workspace,
      detection.projects[0]!
    );
    expect(project.tsFiles).toContain('src/app/dashboard.component.ts');
    expect(project.htmlFiles).toContain('src/app/dashboard.component.html');
    expect(project.styleFiles).toContain('src/app/dashboard.component.css');
    expect(project.tsConfigPath).toBe('tsconfig.json');
  });

  it('detects and loads the ngmodule-app characterization fixture', async () => {
    const workspace = await createDiskWorkspace(
      path.join(FIXTURES_ROOT, 'ngmodule-app')
    );

    const detection = await angularAdapter.detect(workspace);
    expect(detection.detected).toBe(true);
    expect(detection.projects).toHaveLength(1);

    const project = await angularAdapter.loadProject(
      workspace,
      detection.projects[0]!
    );
    expect(project.tsFiles).toContain('src/app/app.module.ts');
    expect(project.tsFiles).toContain('src/app/legacy.component.ts');
    expect(project.htmlFiles).toContain('src/app/legacy.component.html');
  });

  it('detects multi-project Angular monorepos with distinct project scopes and config hashes', async () => {
    const workspace = createMemoryWorkspace('/monorepo', {
      'package.json': JSON.stringify({
        name: 'ng-mono',
        dependencies: { '@angular/core': '^19.2.0' },
      }),
      'angular.json': JSON.stringify({
        version: 1,
        projects: {
          portal: {
            projectType: 'application',
            root: 'projects/portal',
            sourceRoot: 'projects/portal/src',
          },
          'shared-ui': {
            projectType: 'library',
            root: 'projects/shared-ui',
            sourceRoot: 'projects/shared-ui/src',
          },
        },
      }),
      'projects/portal/tsconfig.app.json': '{}',
      'projects/portal/src/main.ts': 'export const a = 1;',
      'projects/portal/src/app.component.html': '<p>portal</p>',
      'projects/shared-ui/tsconfig.json': '{}',
      'projects/shared-ui/src/button.component.ts': 'export class Btn {}',
      'projects/shared-ui/src/button.component.scss': '.btn {}',
    });

    const detection = await angularAdapter.detect(workspace);
    expect(detection.detected).toBe(true);
    expect(detection.projects.map((p) => p.projectId)).toEqual([
      'portal',
      'shared-ui',
    ]);
    expect(detection.projects[0]?.version).toBe('19.2.0');
    expect(detection.projects[0]?.configHash).not.toBe(
      detection.projects[1]?.configHash
    );

    const portal = await angularAdapter.loadProject(
      workspace,
      detection.projects[0]!
    );
    const sharedUi = await angularAdapter.loadProject(
      workspace,
      detection.projects[1]!
    );

    expect(portal.tsFiles).toEqual(['projects/portal/src/main.ts']);
    expect(portal.htmlFiles).toEqual(['projects/portal/src/app.component.html']);
    expect(portal.tsConfigPath).toBe('projects/portal/tsconfig.app.json');

    expect(sharedUi.tsFiles).toEqual([
      'projects/shared-ui/src/button.component.ts',
    ]);
    expect(sharedUi.styleFiles).toEqual([
      'projects/shared-ui/src/button.component.scss',
    ]);
    expect(sharedUi.tsConfigPath).toBe('projects/shared-ui/tsconfig.json');
  });

  it('returns detected=false for non-Angular workspaces', async () => {
    const workspace = createMemoryWorkspace('/plain-ts', {
      'package.json': JSON.stringify({ name: 'plain-lib', dependencies: {} }),
      'src/index.ts': 'export const ok = true;',
    });

    const detection = await angularAdapter.detect(workspace);
    expect(detection.detected).toBe(false);
    expect(detection.projects).toEqual([]);
  });
});
