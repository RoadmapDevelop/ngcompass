import { describe, expect, it, vi } from 'vitest';
import type { Task } from '../../../../src/analysis/index.js';

import { createAnalysisSession } from '../../../../src/analysis/analysis/analysis-session.js';
import {
  createProjectAnalysisStrategy,
  partitionTasksIntoSlices,
  type ExecutionPlanSlice,
  type ExecutionStrategy,
  type ExecutionStrategyContext,
} from '../../../../src/analysis/strategies/index.js';

function makeTask(
  filePath: string,
  overrides: Partial<Task> = {}
): Task {
  return {
    taskId: `${filePath}:${overrides.ruleName ?? 'r1'}`,
    ruleName: overrides.ruleName ?? 'r1',
    filePath,
    severity: 'warning',
    options: {},
    inputs: {
      typescript: { path: filePath, hash: 'h', needsAst: true },
    },
    needsTypeChecker: false,
    needsProjectContext: false,
    ...overrides,
  } as Task;
}

describe('partitionTasksIntoSlices', () => {
  it('partitions syntax and pure type-aware tasks without building project context', () => {
    const slices = partitionTasksIntoSlices(
      [
        makeTask('/a.ts'),
        makeTask('/b.ts', { needsTypeChecker: true }),
      ],
      { rootDir: '/workspace' }
    );

    expect(slices.map((s) => s.capabilityClass)).toEqual([
      'syntax',
      'type-aware',
    ]);
    expect(slices[1].buildProjectContext).toBe(false);
  });

  it('combines type-aware and project-context tasks into one project slice to share a single Program', () => {
    const slices = partitionTasksIntoSlices(
      [
        makeTask('/a.ts', { needsTypeChecker: true }),
        makeTask('/b.ts', { needsProjectContext: true }),
      ],
      { rootDir: '/workspace', files: ['/a.ts', '/b.ts', '/c.ts'] }
    );

    expect(slices).toHaveLength(1);
    expect(slices[0].capabilityClass).toBe('project');
    expect(slices[0].tasks).toHaveLength(2);
    expect(slices[0].buildProjectContext).toBe(true);
    expect(slices[0].files).toEqual(['/a.ts', '/b.ts', '/c.ts']);
  });

  it('skips semantic slices when skipTypeCheck is enabled', () => {
    const slices = partitionTasksIntoSlices(
      [
        makeTask('/a.ts'),
        makeTask('/b.ts', { needsProjectContext: true }),
      ],
      { rootDir: '/workspace', skipTypeCheck: true }
    );

    expect(slices.map((s) => s.capabilityClass)).toEqual(['syntax']);
  });
});

describe('ProjectAnalysisStrategy', () => {
  it('supports project slices and delegates with buildProjectContext=true and full project files', async () => {
    const executeSpy = vi.fn().mockResolvedValue({
      strategyId: 'type-aware-process',
      capabilityClass: 'type-aware',
      results: [{ ruleName: 'ngmodule-rule', taskId: 't1', failures: [] }],
      parseErrors: [],
      durationMs: 5,
    });
    const fakeDelegate: ExecutionStrategy = {
      id: 'fake-ta',
      capabilityClasses: ['type-aware'],
      supports: () => true,
      execute: executeSpy,
    };

    const strategy = createProjectAnalysisStrategy({ delegate: fakeDelegate });
    const session = createAnalysisSession();
    const ctx: ExecutionStrategyContext = {
      options: {
        rootDir: '/workspace',
        files: ['/workspace/app.module.ts', '/workspace/app.component.ts'],
      },
      session,
      effectiveMaxWorkers: 2,
      parallelThreshold: 150,
      startTime: 0,
    };
    const slice: ExecutionPlanSlice = {
      capabilityClass: 'project',
      rootDir: '/workspace',
      tasks: [
        makeTask('/workspace/app.module.ts', { needsProjectContext: true }),
      ],
    };

    expect(strategy.supports(slice, ctx)).toBe(true);
    const output = await strategy.execute(slice, ctx);

    expect(output.strategyId).toBe('project-analysis');
    expect(output.capabilityClass).toBe('project');
    expect(output.results).toHaveLength(1);
    expect(executeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        capabilityClass: 'type-aware',
        buildProjectContext: true,
        files: ['/workspace/app.module.ts', '/workspace/app.component.ts'],
      }),
      ctx
    );
    session.dispose();
  });
});
