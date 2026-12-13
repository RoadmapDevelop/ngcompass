import { describe, expect, it, vi } from 'vitest';
import {
  InfrastructureErrorCollector,
  type RuleResult,
} from '../../../../src/core/index.js';
import type { Task } from '../../../../src/analysis/index.js';

import { createAnalysisSession } from '../../../../src/analysis/analysis/analysis-session.js';
import { createRuleExecutor } from '../../../../src/analysis/execution/rule-executor.js';
import {
  createInProcessSyntaxStrategy,
  executeLocalFileBatches,
  type ExecutionPlanSlice,
  type ExecutionStrategyContext,
} from '../../../../src/analysis/strategies/index.js';
import type { AnalysisContext } from '../../../../src/analysis/models/index.js';

function makeTask(
  filePath: string,
  ruleName = 'test-rule',
  taskId = `task-${filePath}-${ruleName}`
): Task {
  return {
    taskId,
    ruleName,
    filePath,
    severity: 'warning',
    options: {},
    inputs: {
      typescript: {
        path: filePath,
        hash: 'h1',
        needsAst: false,
      },
    },
    needsTypeChecker: false,
    needsProjectContext: false,
  } as Task;
}

describe('InProcessSyntaxStrategy', () => {
  it('supports syntax slices and rejects non-syntax slices', () => {
    const strategy = createInProcessSyntaxStrategy();
    const ctx: ExecutionStrategyContext = {
      options: { rootDir: '/workspace' },
      session: createAnalysisSession(),
      effectiveMaxWorkers: 2,
      parallelThreshold: 150,
      startTime: 0,
    };

    expect(
      strategy.supports(
        { capabilityClass: 'syntax', tasks: [], rootDir: '/workspace' },
        ctx
      )
    ).toBe(true);
    expect(
      strategy.supports(
        { capabilityClass: 'type-aware', tasks: [], rootDir: '/workspace' },
        ctx
      )
    ).toBe(false);
  });

  it('executes grouped file tasks in-process and emits progress callbacks', async () => {
    const strategy = createInProcessSyntaxStrategy();
    const notifyProgress = vi.fn();
    const onFileProgress = vi.fn();
    const ruleExecutor = createRuleExecutor(
      (ruleNames) =>
        ruleNames.map(
          (ruleName): RuleResult => ({
            ruleName,
            failures: [],
          })
        ),
      () => true
    );

    const tasks = [
      makeTask('/workspace/a.ts', 'rule-1'),
      makeTask('/workspace/a.ts', 'rule-2'),
      makeTask('/workspace/b.ts', 'rule-1'),
    ];
    const slice: ExecutionPlanSlice = {
      capabilityClass: 'syntax',
      tasks,
      rootDir: '/workspace',
    };
    const session = createAnalysisSession();

    const output = await strategy.execute(slice, {
      options: { rootDir: '/workspace', ruleExecutor },
      session,
      effectiveMaxWorkers: 2,
      parallelThreshold: 150,
      startTime: 0,
      notifyProgress,
      onFileProgress,
    });

    expect(output.strategyId).toBe('in-process-syntax');
    expect(output.capabilityClass).toBe('syntax');
    expect(output.results).toHaveLength(3);
    expect(notifyProgress).toHaveBeenCalledTimes(2);
    expect(onFileProgress).toHaveBeenCalledTimes(2);
    session.dispose();
  });

  it('aborts immediately when session is already aborted', async () => {
    const strategy = createInProcessSyntaxStrategy();
    const controller = new AbortController();
    controller.abort(new Error('cancelled-by-test'));
    const session = createAnalysisSession({ signal: controller.signal });

    await expect(
      strategy.execute(
        {
          capabilityClass: 'syntax',
          tasks: [makeTask('/workspace/a.ts')],
          rootDir: '/workspace',
        },
        {
          options: { rootDir: '/workspace' },
          session,
          effectiveMaxWorkers: 1,
          parallelThreshold: 150,
          startTime: 0,
        }
      )
    ).rejects.toThrow('cancelled-by-test');
    session.dispose();
  });

  it('isolates failing file batches, records infrastructure errors, and evicts files', async () => {
    const evict = vi.fn();
    const context: AnalysisContext = {
      rootDir: '/workspace',
      readFile: vi.fn().mockResolvedValue('export class Sample {}'),
      getProgram: vi.fn().mockResolvedValue({} as never),
      getTemplate: vi.fn().mockResolvedValue(undefined),
      getStyle: vi.fn().mockResolvedValue(undefined),
      evict,
      dispose: vi.fn(),
    };

    const ruleExecutor = createRuleExecutor(
      (ruleNames) =>
        ruleNames.map((ruleName) => ({
          ruleName,
          failures: [],
        })),
      (ruleName) => {
        if (ruleName === 'exploding-rule') {
          throw new Error('boom-batch');
        }
        return true;
      }
    );
    const errorCollector = new InfrastructureErrorCollector();
    const onDelta = vi.fn();

    const results = await executeLocalFileBatches({
      tasks: [
        makeTask('/workspace/bad.ts', 'exploding-rule'),
        makeTask('/workspace/good.ts', 'r1'),
      ],
      context,
      concurrency: 2,
      errorCollector,
      ruleExecutor,
      onDelta,
    });

    expect(results).toHaveLength(1);
    expect(evict).toHaveBeenCalledWith('/workspace/bad.ts');
    expect(evict).toHaveBeenCalledWith('/workspace/good.ts');
    expect(onDelta).toHaveBeenCalledTimes(2);
    expect(errorCollector.errors).toHaveLength(1);
  });
});
