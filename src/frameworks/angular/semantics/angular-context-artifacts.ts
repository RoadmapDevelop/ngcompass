/**
 * @fileoverview Maps Angular-specific RuleContext fields into typed angular.*
 * capability artifacts for native RuleDefinition execution.
 */
import type { RuleContext } from '../../../core/index.js';
import {
  ANGULAR_COMPONENT_GRAPH_CAPABILITY,
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  type AngularProjectDescriptor,
  type AngularTemplateAstArtifact,
} from '../capabilities/angular-capabilities.js';

const EMPTY_PROJECT_DESCRIPTOR: AngularProjectDescriptor = Object.freeze({
  projectId: '',
  workspaceRoot: '',
  root: '',
  sourceRoot: '',
  configHash: '',
  tsFiles: [],
  htmlFiles: [],
  styleFiles: [],
  tags: [],
});

export function buildAngularArtifactsFromRuleContext(
  context: RuleContext
): ReadonlyMap<string, unknown> {
  const artifacts = new Map<string, unknown>();

  if (context.template) {
    artifacts.set(ANGULAR_TEMPLATE_AST_CAPABILITY.id, {
      filePath: context.templateFilePath ?? context.filePath,
      ast: context.template,
    } satisfies AngularTemplateAstArtifact);
  }
  if (context.typeChecker || context.angularTypes) {
    artifacts.set(ANGULAR_TYPE_CHECKER_CAPABILITY.id, {
      typeChecker: context.typeChecker,
      angularTypes: context.angularTypes,
    });
  }
  if (context.project || context.crossRef) {
    artifacts.set(ANGULAR_PROJECT_CAPABILITY.id, {
      project: EMPTY_PROJECT_DESCRIPTOR,
      projectContext: context.project,
      crossRef: context.crossRef,
    });
  }
  if (context.project?.componentGraph) {
    artifacts.set(
      ANGULAR_COMPONENT_GRAPH_CAPABILITY.id,
      context.project.componentGraph
    );
  }

  return artifacts;
}
