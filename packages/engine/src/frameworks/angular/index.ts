/**
 * @fileoverview First-party Angular FrameworkAdapter (ARC-08 / ARC-09).
 */
import type { ArtifactProvider, FrameworkAdapter } from '@ngcompass/common';
import { ANGULAR_CAPABILITIES } from './capabilities/angular-capabilities.js';
import { detectAngularWorkspace } from './detection/angular-workspace-detector.js';
import {
  loadAngularProject,
  type AngularProject,
} from './project/angular-project.js';
import { createAngularSemanticProviders } from './semantics/semantic-providers.js';
import { createAngularTemplateAstProvider } from './template/template-ast-provider.js';

export * from './capabilities/angular-capabilities.js';
export { detectAngularWorkspace } from './detection/angular-workspace-detector.js';
export {
  loadAngularProject,
  type AngularProject,
} from './project/angular-project.js';
export { createAngularSemanticProviders } from './semantics/semantic-providers.js';
export { createAngularTemplateAstProvider } from './template/template-ast-provider.js';

export const angularAdapter: FrameworkAdapter<AngularProject> = {
  id: 'angular',
  displayName: 'Angular',
  capabilities: ANGULAR_CAPABILITIES,
  detect: detectAngularWorkspace,
  loadProject: loadAngularProject,
  createArtifactProviders(
    project: AngularProject
  ): readonly ArtifactProvider<unknown>[] {
    return [
      createAngularTemplateAstProvider(),
      ...createAngularSemanticProviders(project),
    ];
  },
};
