/**
 * @fileoverview Project-scoped Angular semantic ArtifactProviders (type-checker,
 * project context, and component graph) sharing a single TypeScript program per project.
 */
import path from 'node:path';
import {
  requireCapability,
  type ArtifactComputeContext,
  type ArtifactProvider,
  type ParserOptions,
  type TypeAwareAnalysisContext,
} from '../../../core/index.js';
import { createTypeAwareAnalysisContext } from './type-aware-context.js';
import {
  ANGULAR_COMPONENT_GRAPH_CAPABILITY,
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  type AngularComponentGraphArtifact,
  type AngularProjectArtifact,
  type AngularTypeCheckerArtifact,
} from '../capabilities/angular-capabilities.js';
import type { AngularProject } from '../project/angular-project.js';

function buildTypeAwareContextForProject(
  project: AngularProject
): TypeAwareAnalysisContext {
  const projectDir = project.root
    ? path.resolve(project.workspaceRoot, project.root)
    : project.workspaceRoot;
  const allFiles = [
    ...project.tsFiles,
    ...project.htmlFiles,
    ...project.styleFiles,
  ].map((rel) => path.resolve(project.workspaceRoot, rel));

  const parserOptions: ParserOptions | undefined = project.tsConfigPath
    ? {
        project: path.resolve(project.workspaceRoot, project.tsConfigPath),
        tsconfigRootDir: projectDir,
      }
    : undefined;

  return createTypeAwareAnalysisContext(projectDir, allFiles, {
    parserOptions,
    buildProjectContext: true,
  });
}

function createTypeCheckerProvider(
  project: AngularProject,
  getOrCreateContext: () => TypeAwareAnalysisContext
): ArtifactProvider<AngularTypeCheckerArtifact> {
  return {
    provides: ANGULAR_TYPE_CHECKER_CAPABILITY,
    scope: 'project',
    dependsOn: [],
    cacheVersion: project.configHash,
    async compute(
      ctx: ArtifactComputeContext
    ): Promise<AngularTypeCheckerArtifact> {
      const taCtx = getOrCreateContext();
      const probeFile = ctx.filePath ?? project.tsFiles[0] ?? '';
      return {
        program: taCtx.getTsProgram(),
        typeChecker: await taCtx.getTypeChecker(probeFile),
        angularTypes: taCtx.getAngularTypes(),
      };
    },
  };
}

function createProjectProvider(
  project: AngularProject,
  getOrCreateContext: () => TypeAwareAnalysisContext
): ArtifactProvider<AngularProjectArtifact> {
  return {
    provides: ANGULAR_PROJECT_CAPABILITY,
    scope: 'project',
    dependsOn: [requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY)],
    cacheVersion: project.configHash,
    compute(_ctx: ArtifactComputeContext): AngularProjectArtifact {
      const projectContext = getOrCreateContext().getProjectContext();
      return {
        project,
        ...(projectContext ? { projectContext } : {}),
      };
    },
  };
}

function createComponentGraphProvider(
  project: AngularProject
): ArtifactProvider<AngularComponentGraphArtifact> {
  return {
    provides: ANGULAR_COMPONENT_GRAPH_CAPABILITY,
    scope: 'project',
    dependsOn: [requireCapability(ANGULAR_PROJECT_CAPABILITY)],
    cacheVersion: project.configHash,
    compute(ctx: ArtifactComputeContext): AngularComponentGraphArtifact {
      const projectArtifact = ctx.dependencies.require(
        ANGULAR_PROJECT_CAPABILITY
      );
      return projectArtifact.projectContext?.componentGraph ?? new Map();
    },
  };
}

/**
 * Creates project-scoped semantic providers sharing one lazy TypeAwareAnalysisContext
 * so ts.createProgram and buildProjectContext execute at most once per project.
 */
export function createAngularSemanticProviders(
  project: AngularProject
): readonly ArtifactProvider<unknown>[] {
  let sharedContext: TypeAwareAnalysisContext | undefined;
  const getOrCreateContext = (): TypeAwareAnalysisContext => {
    if (!sharedContext) {
      sharedContext = buildTypeAwareContextForProject(project);
    }
    return sharedContext;
  };

  return [
    createTypeCheckerProvider(project, getOrCreateContext),
    createProjectProvider(project, getOrCreateContext),
    createComponentGraphProvider(project),
  ];
}
