/**
 * @fileoverview Parallel syntax worker-thread entrypoint owned by the CLI composition root (ARC-11).
 */
import { parentPort, workerData } from 'node:worker_threads';
import type { RuleResult } from '../../core/index.js';
import {
  createAnalysisContext,
  createRuleExecutionAdapter,
  createRuleExecutor,
  executeBatchedTasks,
  type Task,
} from '../../analysis/index.js';
import { defaultNodeFileSystemPort } from '../../infrastructure/index.js';
import { createBuiltinRuleRegistry } from '../../rules/index.js';
import { buildWorkerProgress } from './worker-progress.js';

interface ExecutionWorkerData {
  readonly rootDir: string;
  readonly tasks: Task[];
}

const main = async (): Promise<void> => {
  const registry = createBuiltinRuleRegistry();
  const adapter = createRuleExecutionAdapter(registry);
  const ruleExecutor = createRuleExecutor(
    adapter.executeBatchedRules,
    adapter.isRegisteredRule
  );

  if (!parentPort) return;

  const { rootDir, tasks } = workerData as ExecutionWorkerData;
  const results: RuleResult[] = [];
  const errors: Array<{ task: Task; error: string }> = [];
  const context = createAnalysisContext(rootDir, defaultNodeFileSystemPort);

  const tasksByFile = new Map<string, Task[]>();
  for (const task of tasks) {
    const fileTasks = tasksByFile.get(task.filePath) ?? [];
    fileTasks.push(task);
    tasksByFile.set(task.filePath, fileTasks);
  }

  for (const [filePath, fileTasks] of tasksByFile) {
    const fileStart = performance.now();
    try {
      const batchResults = await executeBatchedTasks(
        fileTasks,
        context,
        undefined,
        ruleExecutor
      );
      results.push(...batchResults);
      parentPort.postMessage(
        buildWorkerProgress(
          filePath,
          fileTasks.length,
          batchResults,
          performance.now() - fileStart,
          false
        )
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      for (const task of fileTasks) errors.push({ task, error: message });
      parentPort.postMessage(
        buildWorkerProgress(
          filePath,
          fileTasks.length,
          [],
          performance.now() - fileStart,
          false
        )
      );
    } finally {
      context.evict(filePath);
    }
  }

  parentPort.postMessage({ results, errors });
};

void main();
