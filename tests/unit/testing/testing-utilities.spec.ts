import { describe, expect, it } from 'vitest';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
} from '../../../packages/common/src/index.js';
import {
  createFakeFrameworkAdapter,
  createVirtualWorkspace,
  runRuleInMemory,
} from '../../../src/testing/index.js';

describe('src/testing public utilities', () => {
  it('creates deterministic virtual workspaces and fake adapters', async () => {
    const workspace = createVirtualWorkspace({
      'src/b.ts': 'export const b = 2;',
      'src/a.ts': 'export const a = 1;',
    });

    expect(workspace.files).toEqual(['src/a.ts', 'src/b.ts']);
    expect(await workspace.exists('src/a.ts')).toBe(true);
    expect(await workspace.readFile('src/b.ts')).toBe('export const b = 2;');

    const adapter = createFakeFrameworkAdapter({ id: 'sample' });
    const detection = await adapter.detect(workspace);
    expect(detection.detected).toBe(true);
    expect(detection.projects[0]?.adapterId).toBe('sample');
  });

  it('executes a RuleDefinition deterministically via runRuleInMemory', async () => {
    const noTodoRule = defineRule({
      id: 'test-no-todo',
      meta: {
        id: 'test-no-todo',
        description: 'Disallow TODO comments.',
        category: 'correctness',
        defaultSeverity: 'warn',
        tags: ['test'],
        analysisKind: 'syntax',
      },
      requirements: {
        capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
      },
      create(ctx) {
        return {
          onFile() {
            const source = ctx.capabilities.require(SOURCE_TEXT_CAPABILITY);
            const lines = source.content.split('\n');
            lines.forEach((line, index) => {
              if (line.includes('TODO')) {
                ctx.report({
                  message: 'Avoid TODO comment.',
                  location: { file: ctx.filePath, line: index + 1, column: 1 },
                });
              }
            });
          },
        };
      },
    });

    const result = await runRuleInMemory({
      rule: noTodoRule,
      files: {
        'src/clean.ts': 'export const ok = true;\n',
        'src/dirty.ts': '// TODO: fix\nexport const bad = false;\n',
      },
    });

    expect(result.totalFiles).toBe(2);
    expect(result.totalWarnings).toBe(1);
    expect(result.diagnostics[0]?.ruleId).toBe('test-no-todo');
    expect(result.diagnostics[0]?.location.file).toBe('src/dirty.ts');
  });
});
