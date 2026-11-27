import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMemoryFileSystemPort } from '../../../../src/core/index.js';
import { createAnalysisContext } from '../../../../src/languages/context/analysis-context.js';
import { analyzeFileCallGraph } from '../../../../src/analysis/callgraph/compute-file-call-graph.js';
import { computeProjectComplexity } from '../../../../src/analysis/complexity/compute-project-complexity.js';

describe('Engine analysis utilities with in-memory FileSystemPort (ARC-21)', () => {
  it('reads and parses TS, HTML, and CSS through injected FileSystemPort', async () => {
    const rootDir = path.resolve('virtual-engine-repo');
    const tsFile = path.join(rootDir, 'src', 'app.component.ts');
    const htmlFile = path.join(rootDir, 'src', 'app.component.html');
    const cssFile = path.join(rootDir, 'src', 'app.component.css');

    const fs = createMemoryFileSystemPort({
      [tsFile]:
        'export function compute(x: number): number { return x > 0 ? x : -x; }',
      [htmlFile]: '<section><span>Hello</span></section>',
      [cssFile]: '.hero { display: block; }',
    });

    const ctx = createAnalysisContext(rootDir, fs);
    const program = await ctx.getProgram(tsFile);
    expect(program.body.length).toBeGreaterThan(0);

    const template = await ctx.getTemplate(htmlFile);
    expect(template).toBeDefined();

    const style = await ctx.getStyle(cssFile);
    expect(style).toBeDefined();

    const callGraph = await analyzeFileCallGraph(tsFile, fs);
    expect(callGraph).not.toBeNull();

    const complexity = await computeProjectComplexity([tsFile], {
      rootDir,
      fs,
    });
    expect(complexity).toHaveLength(1);
    expect(complexity[0]?.functions[0]?.name).toBe('compute');
  });
});
