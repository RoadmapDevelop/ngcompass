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
} from '@ngcompass/common';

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

export function createFakeFrameworkAdapter(
  options: CreateFakeFrameworkAdapterOptions = {}
): FrameworkAdapter<FakeProjectModel> {
  const id = options.id ?? 'fake-framework';
  const displayName = options.displayName ?? 'FakeFramework';
  const projectId = options.projectId ?? 'default';
  const projectRoot = options.projectRoot ?? '';
  const version = options.version ?? '1.0.0';
  const capabilities = options.capabilities ?? [];

  return {
    id,
    displayName,
    capabilities,
    detect(_workspace: Workspace) {
      const detected: DetectedProject = {
        projectId,
        adapterId: id,
        root: projectRoot,
        sourceRoot: projectRoot ? `${projectRoot}/src` : 'src',
        version,
        configHash: `${id}-${projectId}-${version}`,
      };
      return {
        adapterId: id,
        detected: true,
        confidence: 'high',
        projects: [detected],
      };
    },
    loadProject(_workspace: Workspace, detected: DetectedProject): FakeProjectModel {
      return {
        projectId: detected.projectId,
        root: detected.root,
        configHash: detected.configHash,
      };
    },
    createArtifactProviders(
      project: FakeProjectModel
    ): readonly ArtifactProvider<unknown>[] {
      return options.createArtifactProviders?.(project) ?? [];
    },
  };
}
