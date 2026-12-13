import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
  InfrastructureErrorCollector,
  type RuleResult,
} from '../../../../src/core/index.js';
import type { Task } from '../../../../src/analysis/index.js';

import { createAnalysisSession } from '../../../../src/analysis/analysis/analysis-session.js';
import {
  createTypeAwareProcessStrategy,
  type ExecutionPlanSlice,
  type ExecutionStrategyContext,
  type TypeAwareChildProcessLike,
} from '../../../../src/analysis/strategies/index.js';

class FakeChildProcess extends EventEmitter implements TypeAwareChildProcessLike {
  readonly stdout = null;
  readonly stderr = null;
  killed = false;
  readonly sentMessages: unknown[] = [];

  send(message: unknown): boolean {
    this.sentMessages.push(message);
    return true;
  }

  kill(): boolean {
    this.killed = true;
    return true;
  }
}

function makeTypeAwareTask(filePath: string, ruleName = 'ta-rule'): Task {
  return {
    taskId: `${filePath}:${ruleName}`,
    ruleName,
    filePath,
    severity: 'warning',
    options: {},
    inputs: {
      typescript: { path: filePath, hash: 'h', needsAst: true },
    },
    needsTypeChecker: true,
    needsProjectContext: false,
  } as Task;
}

describe('TypeAwareProcessStrategy', () => {
  it('streams results, quarantines a crashing poison file, and resumes remaining files', async () => {
    let spawnCount = 0;
    const onFileSkipped = vi.fn();
    const onNotice = vi.fn();
    const errorCollector = new InfrastructureErrorCollector();

    const strategy = createTypeAwareProcessStrategy({
      childFactory: () => {
        spawnCount++;
        const child = new FakeChildProcess();
        const attempt = spawnCount;
        queueMicrotask(() => {
          child.emit('message', { kind: 'ready' });
          if (attempt === 1) {
            // File A succeeds, then child crashes while analyzing File B.
            child.emit('message', {
              kind: 'file-result',
              filePath: '/workspace/a.ts',
              results: [{ ruleName: 'ta-rule', taskId: 'a', failures: [] }] as RuleResult[],
            });
            child.emit('message', {
              kind: 'file-start',
              filePath: '/workspace/b.ts',
            });
            child.emit('exit', 1);
            return;
          }
          // Second spawn receives only remaining file C (B was quarantined).
          const payload = child.sentMessages[0] as { files: string[] };
          for (const file of payload.files) {
            child.emit('message', {
              kind: 'file-result',
              filePath: file,
              results: [{ ruleName: 'ta-rule', taskId: file, failures: [] }] as RuleResult[],
            });
          }
          child.emit('message', { kind: 'complete' });
        });
        return child;
      },
    });

    const session = createAnalysisSession();
    const slice: ExecutionPlanSlice = {
      capabilityClass: 'type-aware',
      rootDir: '/workspace',
      tasks: [
        makeTypeAwareTask('/workspace/a.ts'),
        makeTypeAwareTask('/workspace/b.ts'),
        makeTypeAwareTask('/workspace/c.ts'),
      ],
    };
    const ctx: ExecutionStrategyContext = {
      options: {
        rootDir: '/workspace',
        typeAwareWorkerPath: '/fake/type-aware-worker.js',
        onFileSkipped,
        onNotice,
        errorCollector,
      },
      session,
      effectiveMaxWorkers: 1,
      parallelThreshold: 150,
      startTime: 0,
    };

    const output = await strategy.execute(slice, ctx);

    expect(spawnCount).toBe(2);
    expect(output.results).toHaveLength(2);
    expect(onFileSkipped).toHaveBeenCalledWith('/workspace/b.ts');
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining('b.ts'));
    expect(errorCollector.errors).toHaveLength(1);
    session.dispose();
  });

  it('splits large workloads into chunks according to chunkSize', async () => {
    const chunkFilesSeen: string[][] = [];
    const strategy = createTypeAwareProcessStrategy({
      chunkSize: 1,
      childFactory: () => {
        const child = new FakeChildProcess();
        queueMicrotask(() => {
          const payload = child.sentMessages[0] as { files: string[] };
          chunkFilesSeen.push(payload.files);
          child.emit('message', { kind: 'ready' });
          for (const file of payload.files) {
            child.emit('message', {
              kind: 'file-result',
              filePath: file,
              results: [{ ruleName: 'ta-rule', taskId: file, failures: [] }],
            });
          }
          child.emit('message', { kind: 'complete' });
        });
        return child;
      },
    });

    const session = createAnalysisSession();
    const output = await strategy.execute(
      {
        capabilityClass: 'type-aware',
        rootDir: '/workspace',
        tasks: [
          makeTypeAwareTask('/workspace/a.ts'),
          makeTypeAwareTask('/workspace/b.ts'),
        ],
      },
      {
        options: {
          rootDir: '/workspace',
          typeAwareWorkerPath: '/fake/type-aware-worker.js',
        },
        session,
        effectiveMaxWorkers: 1,
        parallelThreshold: 150,
        startTime: 0,
      }
    );

    expect(chunkFilesSeen).toEqual([['/workspace/a.ts'], ['/workspace/b.ts']]);
    expect(output.results).toHaveLength(2);
    session.dispose();
  });

  it('kills the child process and aborts cleanly without quarantining on AbortSignal', async () => {
    const controller = new AbortController();
    const onFileSkipped = vi.fn();
    let spawnedChild: FakeChildProcess | undefined;

    const strategy = createTypeAwareProcessStrategy({
      childFactory: () => {
        spawnedChild = new FakeChildProcess();
        return spawnedChild;
      },
    });

    const session = createAnalysisSession({ signal: controller.signal });
    const promise = strategy.execute(
      {
        capabilityClass: 'type-aware',
        rootDir: '/workspace',
        tasks: [makeTypeAwareTask('/workspace/a.ts')],
      },
      {
        options: {
          rootDir: '/workspace',
          typeAwareWorkerPath: '/fake/type-aware-worker.js',
          onFileSkipped,
        },
        session,
        effectiveMaxWorkers: 1,
        parallelThreshold: 150,
        startTime: 0,
      }
    );

    await Promise.resolve();
    controller.abort(new Error('cancel-type-aware'));

    await expect(promise).rejects.toThrow('cancel-type-aware');
    expect(spawnedChild?.killed).toBe(true);
    expect(onFileSkipped).not.toHaveBeenCalled();
    session.dispose();
  });
});
