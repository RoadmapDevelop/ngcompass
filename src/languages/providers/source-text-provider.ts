/**
 * @fileoverview FileSystemPort-backed source.text ArtifactProvider (ARC-23).
 */
import path from 'node:path';
import {
  Locator,
  SOURCE_TEXT_CAPABILITY,
  type ArtifactComputeContext,
  type ArtifactProvider,
  type FileSystemPort,
  type SourceTextArtifact,
} from '../../core/index.js';

export function createSourceTextProvider(
  fs: FileSystemPort
): ArtifactProvider<SourceTextArtifact> {
  return {
    provides: SOURCE_TEXT_CAPABILITY,
    scope: 'file',
    dependsOn: [],
    cacheVersion: '1',
    async compute(ctx: ArtifactComputeContext): Promise<SourceTextArtifact> {
      const filePath = ctx.filePath ?? '';
      const resolvedPath = path.isAbsolute(filePath)
        ? filePath
        : path.resolve(ctx.workspaceRoot, filePath);
      const content = await fs.readFile(resolvedPath);
      return {
        filePath,
        content,
        locator: new Locator(content),
      };
    },
  };
}
