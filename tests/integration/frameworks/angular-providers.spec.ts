/**
 * @fileoverview Integration tests for ARC-09 Angular template AST and semantic ArtifactProviders.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHtml } from '../../../packages/ast/src/index.js';
import {
  Locator,
  SOURCE_TEXT_CAPABILITY,
  createCapabilityReader,
  type Workspace,
} from '../../../packages/common/src/index.js';
import {
  ANGULAR_COMPONENT_GRAPH_CAPABILITY,
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  angularAdapter,
  type AngularComponentGraphArtifact,
  type AngularProjectArtifact,
  type AngularTemplateAstArtifact,
  type AngularTypeCheckerArtifact,
} from '../../../packages/engine/src/index.js';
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

describe('ARC-09 Angular Template & Semantic ArtifactProviders', () => {
  it('exposes all four Angular-namespaced capabilities on angularAdapter', () => {
    expect(angularAdapter.capabilities.map((c) => c.id)).toEqual([
      'angular.template.ast',
      'angular.type-checker',
      'angular.project',
      'angular.component-graph',
    ]);
  });

  it('produces template AST identical to direct parseHtml output', async () => {
    const fixtureRoot = path.join(FIXTURES_ROOT, 'standalone-app');
    const workspace = await createDiskWorkspace(fixtureRoot);
    const detection = await angularAdapter.detect(workspace);
    const project = await angularAdapter.loadProject(
      workspace,
      detection.projects[0]!
    );

    const providers = angularAdapter.createArtifactProviders(project);
    const templateProvider = providers.find(
      (p) => p.provides.id === ANGULAR_TEMPLATE_AST_CAPABILITY.id
    );
    expect(templateProvider).toBeDefined();

    const htmlRel = 'src/app/dashboard.component.html';
    const htmlContent = (await workspace.readFile(htmlRel))!;

    const artifact = (await templateProvider!.compute({
      workspaceRoot: fixtureRoot,
      projectId: project.projectId,
      filePath: htmlRel,
      dependencies: createCapabilityReader(
        new Map<string, unknown>([
          [
            SOURCE_TEXT_CAPABILITY.id,
            {
              filePath: htmlRel,
              content: htmlContent,
              locator: new Locator(htmlContent),
            },
          ],
        ])
      ),
    })) as AngularTemplateAstArtifact;

    const direct = parseHtml(htmlContent);
    expect(artifact.filePath).toBe(htmlRel);
    expect(artifact.ast).toEqual(direct);
  });

  it('materializes shared TypeChecker, ProjectContext, and ComponentGraph artifacts cleanly', async () => {
    const fixtureRoot = path.join(FIXTURES_ROOT, 'standalone-app');
    const workspace = await createDiskWorkspace(fixtureRoot);
    const detection = await angularAdapter.detect(workspace);
    const project = await angularAdapter.loadProject(
      workspace,
      detection.projects[0]!
    );

    const providers = angularAdapter.createArtifactProviders(project);
    const byId = new Map(providers.map((p) => [p.provides.id, p]));

    const typeCheckerArtifact = (await byId
      .get(ANGULAR_TYPE_CHECKER_CAPABILITY.id)!
      .compute({
        workspaceRoot: fixtureRoot,
        projectId: project.projectId,
        dependencies: createCapabilityReader(new Map()),
      })) as AngularTypeCheckerArtifact;

    expect(typeCheckerArtifact.program).toBeDefined();
    expect(typeCheckerArtifact.typeChecker).toBeDefined();
    expect(typeCheckerArtifact.angularTypes).toBeDefined();

    const projectArtifact = (await byId
      .get(ANGULAR_PROJECT_CAPABILITY.id)!
      .compute({
        workspaceRoot: fixtureRoot,
        projectId: project.projectId,
        dependencies: createCapabilityReader(
          new Map([[ANGULAR_TYPE_CHECKER_CAPABILITY.id, typeCheckerArtifact]])
        ),
      })) as AngularProjectArtifact;

    expect(projectArtifact.project.projectId).toBe('standalone-app');
    expect(projectArtifact.projectContext).toBeDefined();
    expect(projectArtifact.projectContext!.standaloneComponents.size).toBeGreaterThan(0);

    const componentGraph = (await byId
      .get(ANGULAR_COMPONENT_GRAPH_CAPABILITY.id)!
      .compute({
        workspaceRoot: fixtureRoot,
        projectId: project.projectId,
        dependencies: createCapabilityReader(
          new Map([[ANGULAR_PROJECT_CAPABILITY.id, projectArtifact]])
        ),
      })) as AngularComponentGraphArtifact;

    expect(componentGraph.size).toBeGreaterThan(0);
    const componentEntries = [...componentGraph.values()];
    expect(
      componentEntries.some((entry) =>
        entry.tsPath.endsWith('dashboard.component.ts')
      )
    ).toBe(true);
  });
});
