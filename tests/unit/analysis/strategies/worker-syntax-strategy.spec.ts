import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import type { RuleResult } from '../../../../src/core/index.js';
import type { Task } from '../../../../src/analysis/index.js';

import { createAnalysisSession } from '../../../../src/analysis/analysis/analysis-session.js';
import { createRuleExecutor } from '../../../../src/analysis/execution/rule-executor.js';
import {
  createWorkerPool,
  type WorkerChunkData,
  type WorkerLike,
} from '../../../../src/analysis/execution/worker-pool.js';
import {
  createWorkerSyntaxStrategy,
  type ExecutionPlanSlice,
  type ExecutionStrategyContext,
} from '../../../../src/analysis/strategies/index.js';

class FakeWorker extends EventEmitter implements WorkerLike {
  terminated = false;
  readonly terminate = vi.fn(async () => {
    this.terminated = true;
    return 0;
  });
}

function makeTask(filePath: string, ruleName = 'r1', id?: string): Task {
  return {
    taskId: id ?? `${filePath}:${ruleName}`,
    ruleName,
    filePath,
    severity: 'warning',
    options: {},
    inputs: {
      typescript: { path: filePath, hash: 'h', needsAst: false },
    },
    needsTypeChecker: false,
    needsProjectContext: false,
  } as Task;
}

describe('WorkerPool lifecycle', () => {
  it('preserves deterministic chunk order regardless of worker completion timing', async () => {
    const workers: Array<{ worker: FakeWorker; data: WorkerChunkData }> = [];
    const pool = createWorkerPool({
      workerPath: '/fake/worker.js',
      maxWorkers: 2,
      workerFactory: (_path, data) => {
        const worker = new FakeWorker();
        workers.push({ worker, data });
        return worker;
      },
    });

    const promise = pool.execute({
      rootDir: '/workspace',
      tasks: [
        makeTask('/workspace/a.ts', 'r1', 't-a'),
        makeTask('/workspace/b.ts', 'r1', 't-b'),
      ],
    });

    await Promise.resolve();
    expect(workers).toHaveLength(2);

    // Worker 1 (second chunk) finishes BEFORE worker 0 (first chunk).
    workers[1].worker.emit('message', {
      results: workers[1].data.tasks.map((t) => ({
        ruleName: t.ruleName,
        taskId: t.taskId,
        failures: [],
      })),
      errors: [],
    });
    workers[0].worker.emit('message', {
      results: workers[0].data.tasks.map((t) => ({
        ruleName: t.ruleName,
        taskId: t.taskId,
        failures: [],
      })),
      errors: [],
    });

    const results = await promise;
    expect(results.map((r) => r.taskId)).toEqual(['t-a', 't-b']);
    expect(workers[0].worker.listenerCount('message')).toBe(0);
    expect(workers[1].worker.listenerCount('message')).toBe(0);
    await pool.dispose();
  });

  it('terminates sibling workers and cleans all listeners when one worker crashes', async () => {
    const workers: FakeWorker[] = [];
    const pool = createWorkerPool({
      workerPath: '/fake/worker.js',
      maxWorkers: 2,
      workerFactory: () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
    });

    const promise = pool.execute({
      rootDir: '/workspace',
      tasks: [makeTask('/workspace/a.ts'), makeTask('/workspace/b.ts')],
    });

    await Promise.resolve();
    workers[0].emit('exit', 137);

    await expect(promise).rejects.toThrow(/Worker exited with code 137/);
    expect(workers[1].terminated).toBe(true);
    expect(workers[0].listenerCount('exit')).toBe(0);
    expect(workers[1].listenerCount('exit')).toBe(0);
  });

  it('cancels active workers cleanly via AbortSignal without hanging or leaking listeners', async () => {
    const workers: FakeWorker[] = [];
    const controller = new AbortController();
    const pool = createWorkerPool({
      workerPath: '/fake/worker.js',
      maxWorkers: 2,
      workerFactory: () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
    });

    const promise = pool.execute({
      rootDir: '/workspace',
      tasks: [makeTask('/workspace/a.ts'), makeTask('/workspace/b.ts')],
      signal: controller.signal,
    });

    await Promise.resolve();
    controller.abort(new Error('user-cancelled'));

    await expect(promise).rejects.toThrow('user-cancelled');
    expect(workers.every((w) => w.terminated)).toBe(true);
    expect(workers.every((w) => w.listenerCount('message') === 0)).toBe(true);
  });

  it('terminates hung workers when timeoutMs expires', async () => {
    const workers: FakeWorker[] = [];
    const pool = createWorkerPool({
      workerPath: '/fake/worker.js',
      maxWorkers: 1,
      timeoutMs: 25,
      workerFactory: () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
    });

    await expect(
      pool.execute({
        rootDir: '/workspace',
        tasks: [makeTask('/workspace/a.ts')],
      })
    ).rejects.toThrow(/Worker timed out/);
    expect(workers[0].terminated).toBe(true);
    expect(workers[0].listenerCount('message')).toBe(0);
  });
});

describe('WorkerSyntaxStrategy', () => {
  it('supports syntax slices strictly above parallelThreshold', () => {
    const strategy = createWorkerSyntaxStrategy();
    const ctx: ExecutionStrategyContext = {
      options: { rootDir: '/workspace' },
      session: createAnalysisSession(),
      effectiveMaxWorkers: 2,
      parallelThreshold: 2,
      startTime: 0,
    };

    const twoTasks: ExecutionPlanSlice = {
      capabilityClass: 'syntax',
      rootDir: '/workspace',
      tasks: [makeTask('/a.ts'), makeTask('/b.ts')],
    };
    const threeTasks: ExecutionPlanSlice = {
      capabilityClass: 'syntax',
      rootDir: '/workspace',
      tasks: [makeTask('/a.ts'), makeTask('/b.ts'), makeTask('/c.ts')],
    };

    expect(strategy.supports(twoTasks, ctx)).toBe(false);
    expect(strategy.supports(threeTasks, ctx)).toBe(true);
    ctx.session.dispose();
  });

  it('falls back locally with concurrency 1 when a worker crashes', async () => {
    const ruleExecutor = createRuleExecutor(
      (ruleNames) =>
        ruleNames.map((ruleName): RuleResult => ({ ruleName, failures: [] })),
      () => true
    );
    const strategy = createWorkerSyntaxStrategy({
      workerFactory: () => {
        const worker = new FakeWorker();
        queueMicrotask(() => worker.emit('error', new Error('spawn-crash')));
        return worker;
      },
    });

    const session = createAnalysisSession();
    const notifyProgress = vi.fn();
    const slice: ExecutionPlanSlice = {
      capabilityClass: 'syntax',
      rootDir: '/workspace',
      tasks: [makeTask('/workspace/a.ts', 'r1'), makeTask('/workspace/b.ts', 'r1')],
    };

    const result = await strategy.execute(slice, {
      options: {
        rootDir: '/workspace',
        executionWorkerPath: '/fake/execution-worker.js',
        ruleExecutor,
      },
      session,
      effectiveMaxWorkers: 2,
      parallelThreshold: 1,
      startTime: 0,
      notifyProgress,
    });

    expect(result.strategyId).toBe('worker-syntax');
    expect(result.results).toHaveLength(2);
    expect(notifyProgress).toHaveBeenCalledTimes(2);
    session.dispose();
  });
});
