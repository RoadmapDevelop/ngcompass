/**
 * @fileoverview Reusable fake FrameworkAdapter factory for isolated analysis
 * kernel and custom rule testing ("./testing").
 */
import type {
  ArtifactProvider,
  CapabilityToken,
  DetectedProject,
  FrameworkAdapter,
  Workspace,
} from '../core/index.js';

export interface FakeProjectModel {
  readonly projectId: string;
  readonly root: string;
  readonly configHash: string;
}

export interface CreateFakeFrameworkAdapterOptions {
  readonly id?: string;
  readonly displayName?: string;
  readonly projectId?: string;
  readonly projectRoot?: string;
  readonly version?: string;
  readonly capabilities?: readonly CapabilityToken<unknown>[];
  readonly createArtifactProviders?: (
    project: FakeProjectModel
  ) => readonly ArtifactProvider<unknown>[];
}

function buildDetectedProject(
  options: CreateFakeFrameworkAdapterOptions
): DetectedProject {
  const id = options.id ?? 'fake-framework';
  const projectId = options.projectId ?? 'default';
  const projectRoot = options.projectRoot ?? '';
  const version = options.version ?? '1.0.0';
  return {
    projectId,
    adapterId: id,
    root: projectRoot,
    sourceRoot: projectRoot ? `${projectRoot}/src` : 'src',
    version,
    configHash: `${id}-${projectId}-${version}`,
  };
}

export function createFakeFrameworkAdapter(
  options: CreateFakeFrameworkAdapterOptions = {}
): FrameworkAdapter<FakeProjectModel> {
  const id = options.id ?? 'fake-framework';
  const detected = buildDetectedProject(options);

  return {
    id,
    displayName: options.displayName ?? 'FakeFramework',
    capabilities: options.capabilities ?? [],
    detect: (_workspace: Workspace) => ({
      adapterId: id,
      detected: true,
      confidence: 'high',
      projects: [detected],
    }),
    loadProject: (_workspace: Workspace, project: DetectedProject): FakeProjectModel => ({
      projectId: project.projectId,
      root: project.root,
      configHash: project.configHash,
    }),
    createArtifactProviders: (
      project: FakeProjectModel
    ): readonly ArtifactProvider<unknown>[] =>
      options.createArtifactProviders?.(project) ?? [],
  };
}
