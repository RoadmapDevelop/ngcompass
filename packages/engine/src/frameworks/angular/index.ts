/**
 * @fileoverview First-party Angular FrameworkAdapter (ARC-08 / ARC-09).
 */
import type { ArtifactProvider, FrameworkAdapter } from '@ngcompass/common';
import { detectAngularWorkspace } from './detection/angular-workspace-detector.js';
import {
  loadAngularProject,
  type AngularProject,
} from './project/angular-project.js';

export { detectAngularWorkspace } from './detection/angular-workspace-detector.js';
export {
  loadAngularProject,
  type AngularProject,
} from './project/angular-project.js';

export const angularAdapter: FrameworkAdapter<AngularProject> = {
  id: 'angular',
  displayName: 'Angular',
  capabilities: [],
  detect: detectAngularWorkspace,
  loadProject: loadAngularProject,
  createArtifactProviders(_project: AngularProject): readonly ArtifactProvider<unknown>[] {
    return [];
  },
};
