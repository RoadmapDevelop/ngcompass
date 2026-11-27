/**
 * @fileoverview Angular-namespaced CapabilityTokens shared between the Angular
 * framework adapter and Angular built-in RuleDefinitions (ARC-09 / ARC-26).
 */
import {
  defineCapability,
  type AngularTypeIndex,
  type CapabilityToken,
  type ComponentCrossRef,
  type ComponentFiles,
  type ProjectContext,
  type TemplateAst,
} from '../../../core/index.js';
import type ts from 'typescript';

export interface AngularProjectDescriptor {
  readonly projectId: string;
  readonly workspaceRoot: string;
  readonly root: string;
  readonly sourceRoot: string;
  readonly version?: string;
  readonly configHash: string;
  readonly tsConfigPath?: string;
  readonly tsFiles: readonly string[];
  readonly htmlFiles: readonly string[];
  readonly styleFiles: readonly string[];
  readonly tags: readonly string[];
}

export interface AngularTemplateAstArtifact {
  readonly filePath: string;
  readonly ast: TemplateAst;
}

export interface AngularTypeCheckerArtifact {
  readonly program?: ts.Program;
  readonly typeChecker?: ts.TypeChecker;
  readonly angularTypes?: AngularTypeIndex;
}

export interface AngularProjectArtifact {
  readonly project: AngularProjectDescriptor;
  readonly projectContext?: ProjectContext;
  readonly crossRef?: ComponentCrossRef;
}

export type AngularComponentGraphArtifact = ReadonlyMap<string, ComponentFiles>;

export const ANGULAR_TEMPLATE_AST_CAPABILITY: CapabilityToken<AngularTemplateAstArtifact> =
  defineCapability<AngularTemplateAstArtifact>(
    'angular.template.ast',
    '1.0.0',
    'Parsed Angular HTML template AST produced by @angular/compiler.'
  );

export const ANGULAR_TYPE_CHECKER_CAPABILITY: CapabilityToken<AngularTypeCheckerArtifact> =
  defineCapability<AngularTypeCheckerArtifact>(
    'angular.type-checker',
    '1.0.0',
    'TypeScript program, memoized TypeChecker, and AngularTypeIndex for an Angular project.'
  );

export const ANGULAR_PROJECT_CAPABILITY: CapabilityToken<AngularProjectArtifact> =
  defineCapability<AngularProjectArtifact>(
    'angular.project',
    '1.0.0',
    'Angular project metadata and cross-file ProjectContext (imports, NgModules, standalone graph).'
  );

export const ANGULAR_COMPONENT_GRAPH_CAPABILITY: CapabilityToken<AngularComponentGraphArtifact> =
  defineCapability<AngularComponentGraphArtifact>(
    'angular.component-graph',
    '1.0.0',
    'Component-to-template/style/spec file cluster map for an Angular project.'
  );

export const ANGULAR_CAPABILITIES: readonly CapabilityToken<unknown>[] =
  Object.freeze([
    ANGULAR_TEMPLATE_AST_CAPABILITY,
    ANGULAR_TYPE_CHECKER_CAPABILITY,
    ANGULAR_PROJECT_CAPABILITY,
    ANGULAR_COMPONENT_GRAPH_CAPABILITY,
  ]);
