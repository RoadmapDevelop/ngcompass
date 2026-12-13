/**
 * @fileoverview LightningCSS style AST ArtifactProvider (ARC-23).
 */
import {
  requireCapability,
  SOURCE_TEXT_CAPABILITY,
  STYLE_AST_CAPABILITY,
  type ArtifactComputeContext,
  type ArtifactProvider,
  type StyleAst,
  type StyleAstArtifact,
} from '../../core/index.js';
import { parseCss } from '../parsers/css.js';

export function createStyleAstProvider(): ArtifactProvider<StyleAstArtifact> {
  return {
    provides: STYLE_AST_CAPABILITY,
    scope: 'file',
    dependsOn: [requireCapability(SOURCE_TEXT_CAPABILITY)],
    cacheVersion: '1',
    compute(ctx: ArtifactComputeContext): StyleAstArtifact {
      const source = ctx.dependencies.require(SOURCE_TEXT_CAPABILITY);
      const ast = parseCss(source.content, source.filePath) as StyleAst;
      return {
        filePath: source.filePath,
        ast,
      };
    },
  };
}
