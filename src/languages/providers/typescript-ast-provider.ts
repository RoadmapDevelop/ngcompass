/**
 * @fileoverview Oxc TypeScript/JavaScript syntax AST ArtifactProvider (ARC-23).
 */
import {
  requireCapability,
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  type ArtifactComputeContext,
  type ArtifactProvider,
  type TypeScriptAstArtifact,
} from '../../core/index.js';
import { parseTs } from '../parsers/ts.js';

export function createTypeScriptAstProvider(): ArtifactProvider<TypeScriptAstArtifact> {
  return {
    provides: TYPESCRIPT_AST_CAPABILITY,
    scope: 'file',
    dependsOn: [requireCapability(SOURCE_TEXT_CAPABILITY)],
    cacheVersion: '1',
    compute(ctx: ArtifactComputeContext): TypeScriptAstArtifact {
      const source = ctx.dependencies.require(SOURCE_TEXT_CAPABILITY);
      const { program } = parseTs(source.content, source.filePath);
      return {
        filePath: source.filePath,
        program,
      };
    },
  };
}
