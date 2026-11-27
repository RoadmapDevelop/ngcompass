/**
 * @fileoverview Unit tests for ARC-07 FrameworkAdapter, Workspace, FrameworkDetection,
 * and ArtifactProvider contracts including multi-project detection and fake adapter execution.
 */
import { describe, expect, it } from 'vitest';
import {
  CORE_CAPABILITIES,
  SOURCE_TEXT_CAPABILITY,
  createCapabilityReader,
  createCapabilityRegistry,
  defineCapability,
  defineRule,
  requireCapability,
  runRuleDefinitionOnNodes,
  type ArtifactProvider,
  type DetectedProject,
  type FrameworkAdapter,
  type FrameworkDetection,
  type Workspace,
} from '../../../../packages/common/src/index.js';

interface FakeTemplateAst {
  readonly tags: readonly string[];
}

interface FakeFrameworkProject {
  readonly projectId: string;
  readonly root: string;
  readonly version: string;
  readonly configHash: string;
}

const FAKE_TEMPLATE_CAPABILITY = defineCapability<FakeTemplateAst>(
  'fake.template.ast',
  '1.0.0',
  'Typed namespaced template AST owned by the fake framework adapter.'
);

function createInMemoryWorkspace(
  root: string,
  filesMap: Readonly<Record<string, string>>
): Workspace {
  const files = Object.keys(filesMap).sort();
  return {
    root,
    files,
    readFile: async (relativePath) => filesMap[relativePath],
    exists: async (relativePath) => relativePath in filesMap,
  };
}

function createFakeFrameworkAdapter(): FrameworkAdapter<FakeFrameworkProject> {
  return {
    id: 'fake-framework',
    displayName: 'Fake Framework',
    capabilities: [FAKE_TEMPLATE_CAPABILITY],
    async detect(workspace: Workspace): Promise<FrameworkDetection> {
      const configRaw = await workspace.readFile('fake-workspace.json');
      if (!configRaw) {
        return {
          adapterId: 'fake-framework',
          detected: false,
          confidence: 'low',
          projects: [],
        };
      }

      const parsed = JSON.parse(configRaw) as {
        projects: Array<{ id: string; root: string; version: string }>;
      };

      const projects: DetectedProject[] = parsed.projects.map((p) => ({
        projectId: p.id,
        adapterId: 'fake-framework',
        root: p.root,
        sourceRoot: `${p.root}/src`,
        version: p.version,
        configHash: `fake:${p.id}:${p.version}`,
        tags: ['application'],
      }));

      return {
        adapterId: 'fake-framework',
        detected: projects.length > 0,
        confidence: 'high',
        projects,
      };
    },
    loadProject(_workspace, project): FakeFrameworkProject {
      return {
        projectId: project.projectId,
        root: project.root,
        version: project.version ?? '0.0.0',
        configHash: project.configHash,
      };
    },
    createArtifactProviders(
      _project: FakeFrameworkProject
    ): readonly ArtifactProvider<unknown>[] {
      const templateProvider: ArtifactProvider<FakeTemplateAst> = {
        provides: FAKE_TEMPLATE_CAPABILITY,
        scope: 'file',
        dependsOn: [requireCapability(SOURCE_TEXT_CAPABILITY)],
        compute(ctx): FakeTemplateAst {
          const source = ctx.dependencies.require(SOURCE_TEXT_CAPABILITY);
          const matches = source.content.match(/<([a-z-]+)\b/g) ?? [];
          return { tags: matches.map((m) => m.slice(1)) };
        },
      };
      return [templateProvider];
    },
  };
}

describe('ARC-07 FrameworkAdapter & Multi-Project Detection Contracts', () => {
  it('detects multi-project workspaces with distinct adapterId, version, and configHash per project', async () => {
    const workspace = createInMemoryWorkspace('/repo', {
      'fake-workspace.json': JSON.stringify({
        projects: [
          { id: 'web-app', root: 'apps/web', version: '18.2.0' },
          { id: 'admin-app', root: 'apps/admin', version: '19.1.0' },
        ],
      }),
    });

    const adapter = createFakeFrameworkAdapter();
    const detection = await adapter.detect(workspace);

    expect(detection.detected).toBe(true);
    expect(detection.adapterId).toBe('fake-framework');
    expect(detection.projects).toHaveLength(2);
    expect(detection.projects[0]?.configHash).not.toBe(
      detection.projects[1]?.configHash
    );
    expect(detection.projects.map((p) => p.version)).toEqual([
      '18.2.0',
      '19.1.0',
    ]);
  });

  it('registers adapter capabilities and computes typed artifacts for a native rule without any universal AST', async () => {
    const workspace = createInMemoryWorkspace('/repo', {
      'fake-workspace.json': JSON.stringify({
        projects: [{ id: 'web-app', root: 'apps/web', version: '19.0.0' }],
      }),
      'apps/web/src/page.html': '<section><marquee>old</marquee></section>',
    });

    const adapter = createFakeFrameworkAdapter();
    const registry = createCapabilityRegistry([
      ...CORE_CAPABILITIES,
      ...adapter.capabilities,
    ]);
    expect(registry.assertRegistered(FAKE_TEMPLATE_CAPABILITY)).toBe(
      FAKE_TEMPLATE_CAPABILITY
    );

    const detection = await adapter.detect(workspace);
    const project = await adapter.loadProject(workspace, detection.projects[0]!);
    const [provider] = adapter.createArtifactProviders(project);
    expect(provider?.provides).toBe(FAKE_TEMPLATE_CAPABILITY);

    const htmlContent = (await workspace.readFile('apps/web/src/page.html'))!;
    const depReader = createCapabilityReader(
      new Map<string, unknown>([
        [
          SOURCE_TEXT_CAPABILITY.id,
          { filePath: 'apps/web/src/page.html', content: htmlContent },
        ],
      ])
    );

    const templateAst = (await provider!.compute({
      workspaceRoot: workspace.root,
      projectId: project.projectId,
      filePath: 'apps/web/src/page.html',
      dependencies: depReader,
    })) as FakeTemplateAst;

    const noMarqueeRule = defineRule({
      id: 'fake-no-marquee',
      meta: {
        id: 'fake-no-marquee',
        description: 'Disallow <marquee> tags.',
        category: 'template',
        defaultSeverity: 'error',
        tags: ['template'],
        analysisKind: 'template',
      },
      requirements: {
        capabilities: [requireCapability(FAKE_TEMPLATE_CAPABILITY)],
      },
      create(ctx) {
        return {
          onFile() {
            const ast = ctx.capabilities.require(FAKE_TEMPLATE_CAPABILITY);
            if (ast.tags.includes('marquee')) {
              ctx.report({
                message: 'Avoid deprecated <marquee> element.',
                location: { file: ctx.filePath, line: 1, column: 10 },
              });
            }
          },
        };
      },
    });

    const diagnostics = runRuleDefinitionOnNodes(noMarqueeRule, {
      filePath: 'apps/web/src/page.html',
      artifacts: new Map<string, unknown>([
        [FAKE_TEMPLATE_CAPABILITY.id, templateAst],
      ]),
      nodes: [],
    });

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.ruleId).toBe('fake-no-marquee');
    expect(diagnostics[0]?.severity).toBe('error');
  });
});
