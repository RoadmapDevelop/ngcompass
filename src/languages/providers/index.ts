import type { ArtifactProvider, FileSystemPort } from '../../core/index.js';
import { createSourceTextProvider } from './source-text-provider.js';
import { createStyleAstProvider } from './style-ast-provider.js';
import { createTypeScriptAstProvider } from './typescript-ast-provider.js';

export { createSourceTextProvider } from './source-text-provider.js';
export { createTypeScriptAstProvider } from './typescript-ast-provider.js';
export { createStyleAstProvider } from './style-ast-provider.js';

/**
 * Creates the standard framework-neutral language ArtifactProviders
 * (source.text, typescript.ast, style.ast).
 */
export function createCoreLanguageProviders(
  fs: FileSystemPort
): readonly ArtifactProvider<unknown>[] {
  return [
    createSourceTextProvider(fs),
    createTypeScriptAstProvider(),
    createStyleAstProvider(),
  ];
}
