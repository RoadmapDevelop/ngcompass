/**
 * @fileoverview Isolated child-process type-aware worker entrypoint owned by the CLI composition root (ARC-11).
 */
import type { ParserOptions } from '../../core/index.js';
import {
  createRuleExecutionAdapter,
  createRuleExecutor,
  executeBatchedTasks,
  groupTasksByFile,
  requestGarbageCollectionUnderPressure,
  type Task,
} from '../../analysis/index.js';
import { createTypeAwareAnalysisContext } from '../../frameworks/angular/index.js';
import { defaultNodeFileSystemPort } from '../../infrastructure/index.js';
import { createBuiltinRuleRegistry } from '../../rules/index.js';
import { buildWorkerProgress } from './worker-progress.js';

interface TypeAwareWorkerData {
  readonly rootDir: string;
  readonly tasks: Task[];
  readonly files: string[];
  readonly programRootFiles: string[];
  readonly parserOptions?: ParserOptions;
  readonly buildProjectContext: boolean;
  readonly fileConcurrency?: number;
}

const CHILD_GC_PRESSURE_RATIO = 0.8;

const registry = createBuiltinRuleRegistry();
const adapter = createRuleExecutionAdapter(registry);
const ruleExecutor = createRuleExecutor(
  adapter.executeBatchedRules,
  adapter.isRegisteredRule
);

process.on('message', (message: TypeAwareWorkerData) => {
  void executeTypeAwareChunk(message);
});

const executeTypeAwareChunk = async (
  data: TypeAwareWorkerData
): Promise<void> => {
  const context = createTypeAwareAnalysisContext(
    data.rootDir,
    data.files,
    data.parserOptions,
    {
      buildProjectContext: data.buildProjectContext,
      programRootFiles: data.programRootFiles,
    },
    defaultNodeFileSystemPort
  );

  try {
    await context.warmup();
    process.send?.({ kind: 'ready' });
    const tasksByFile = groupTasksByFile(data.tasks);

    await runWithConcurrency(
      Array.from(tasksByFile),
      Math.max(1, data.fileConcurrency ?? 1),
      async ([filePath, fileTasks]) => {
        process.send?.({ kind: 'file-start', filePath });
        const fileStart = performance.now();
        try {
          const fileResults = await executeBatchedTasks(
            fileTasks,
            context,
            undefined,
            ruleExecutor
          );
          process.send?.(
            buildWorkerProgress(
              filePath,
              fileTasks.length,
              fileResults,
              performance.now() - fileStart,
              true
            )
          );
          process.send?.({
            kind: 'file-result',
            filePath,
            results: fileResults,
          });
        } catch {
          process.send?.(
            buildWorkerProgress(
              filePath,
              fileTasks.length,
              [],
              performance.now() - fileStart,
              true
            )
          );
          process.send?.({ kind: 'file-result', filePath, results: [] });
        } finally {
          context.evict(filePath);
          requestGarbageCollectionUnderPressure(CHILD_GC_PRESSURE_RATIO);
        }
      }
    );

    process.send?.({ kind: 'complete' });
  } catch (error) {
    process.send?.({
      kind: 'error',
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    context.dispose();
    process.disconnect?.();
  }
};

async function runWithConcurrency<T, R>(
  items: ReadonlyArray<T>,
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(concurrency, items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex++;
        results[index] = await worker(items[index]);
      }
    })
  );
  return results;
}
