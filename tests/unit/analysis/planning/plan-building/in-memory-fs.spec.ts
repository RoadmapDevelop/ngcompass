import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createMemoryFileSystemPort,
  type ResolvedRule,
} from '../../../../../src/core/index.js';
import { buildExecutionPlan } from '../../../../../src/analysis/planning/plan-building/builder.js';

describe('buildExecutionPlan with in-memory FileSystemPort (ARC-21)', () => {
  it('plans component + template + style tasks without touching real disk', async () => {
    const rootDir = path.resolve('virtual-planner-repo');
    const compTs = path.join(rootDir, 'src', 'app.component.ts');
    const compHtml = path.join(rootDir, 'src', 'app.component.html');
    const compScss = path.join(rootDir, 'src', 'app.component.scss');

    const fs = createMemoryFileSystemPort({
      [compTs]:
        "@Component({ selector: 'app-root', templateUrl: './app.component.html', styleUrl: './app.component.scss' })\nexport class AppComponent {}",
      [compHtml]: '<div>Hello</div>',
      [compScss]: '.root { color: blue; }',
    });

    const rules = new Map<string, ResolvedRule>([
      [
        'sample-component-rule',
        {
          name: 'sample-component-rule',
          severity: 'warn',
          options: {},
          metadata: {
            name: 'sample-component-rule',
            description: 'Sample component rule',
            category: 'angular',
            dependencyType: 'component',
            defaultSeverity: 'warn',
            requires: { tsAst: true, htmlAst: true },
          },
        },
      ],
    ]);

    const result = await buildExecutionPlan({
      files: [compTs, compHtml, compScss],
      rules,
      rootDir,
      fs,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tasks).toHaveLength(1);
    expect(result.data.tasks[0]?.inputs.typescript.path).toBe(compTs);
    expect(result.data.tasks[0]?.inputs.typescript.hash).not.toBe('');
    expect(result.data.tasks[0]?.inputs.template?.path).toBe(compHtml);
  });
});
