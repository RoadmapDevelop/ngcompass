/**
 * @fileoverview Angular HTML template AST ArtifactProvider wrapping @ngcompass/ast parseHtml.
 */
import { parseHtml } from '../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  requireCapability,
  type ArtifactComputeContext,
  type ArtifactProvider,
  type TemplateAst,
} from '../../../core/index.js';
import {
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  type AngularTemplateAstArtifact,
} from '../capabilities/angular-capabilities.js';

/**
 * Creates the file-scoped ArtifactProvider for `angular.template.ast`.
 * Preserves exact angular-html-parser nodes and source spans without any lossy abstraction.
 */
export function createAngularTemplateAstProvider(): ArtifactProvider<AngularTemplateAstArtifact> {
  return {
    provides: ANGULAR_TEMPLATE_AST_CAPABILITY,
    scope: 'file',
    dependsOn: [requireCapability(SOURCE_TEXT_CAPABILITY)],
    cacheVersion: '1',
    compute(context: ArtifactComputeContext): AngularTemplateAstArtifact {
      const source = context.dependencies.require(SOURCE_TEXT_CAPABILITY);
      const parsed = parseHtml(source.content);
      return {
        filePath: source.filePath,
        ast: parsed as unknown as TemplateAst,
      };
    },
  };
}
