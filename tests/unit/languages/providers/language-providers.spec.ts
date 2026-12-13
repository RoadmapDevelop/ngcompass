import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createCapabilityReader,
  createMemoryFileSystemPort,
  SOURCE_TEXT_CAPABILITY,
  STYLE_AST_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
} from '../../../../src/core/index.js';
import {
  createCoreLanguageProviders,
  createSourceTextProvider,
  createStyleAstProvider,
  createTypeScriptAstProvider,
} from '../../../../src/languages/providers/index.js';

describe('Core language ArtifactProviders (ARC-23)', () => {
  it('reads source text via FileSystemPort and parses TS & CSS ASTs', async () => {
    const workspaceRoot = path.resolve('virtual-ast-repo');
    const tsPath = path.join(workspaceRoot, 'src/app.component.ts');
    const cssPath = path.join(workspaceRoot, 'src/app.component.css');

    const fs = createMemoryFileSystemPort({
      [tsPath]: 'export class AppComponent { title = "hi"; }',
      [cssPath]: '.hero { color: red; }',
    });

    const sourceProvider = createSourceTextProvider(fs);
    const tsProvider = createTypeScriptAstProvider();
    const styleProvider = createStyleAstProvider();

    const tsSource = await sourceProvider.compute({
      workspaceRoot,
      filePath: 'src/app.component.ts',
      dependencies: createCapabilityReader(new Map()),
    });
    expect(tsSource.content).toContain('AppComponent');

    const tsAst = await tsProvider.compute({
      workspaceRoot,
      filePath: 'src/app.component.ts',
      dependencies: createCapabilityReader(
        new Map([[SOURCE_TEXT_CAPABILITY.id, tsSource]])
      ),
    });
    expect(tsAst.program?.body.length).toBeGreaterThan(0);

    const cssSource = await sourceProvider.compute({
      workspaceRoot,
      filePath: 'src/app.component.css',
      dependencies: createCapabilityReader(new Map()),
    });
    const styleAst = await styleProvider.compute({
      workspaceRoot,
      filePath: 'src/app.component.css',
      dependencies: createCapabilityReader(
        new Map([[SOURCE_TEXT_CAPABILITY.id, cssSource]])
      ),
    });
    expect(styleAst.ast).toBeDefined();

    const bundle = createCoreLanguageProviders(fs);
    expect(bundle.map((p) => p.provides.id)).toEqual([
      SOURCE_TEXT_CAPABILITY.id,
      TYPESCRIPT_AST_CAPABILITY.id,
      STYLE_AST_CAPABILITY.id,
    ]);
  });
});
