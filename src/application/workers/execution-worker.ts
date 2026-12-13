/**
 * @fileoverview Parallel syntax worker-thread entrypoint owned by the CLI composition root (ARC-11).
 */
import { parentPort, workerData } from 'node:worker_threads';
import type { RuleResult, WorkerFileProgress } from '../../core/index.js';
import {
  createAnalysisContext,
  createRuleExecutionAdapter,
  createRuleExecutor,
  executeBatchedTasks,
  groupTasksByFile,
  type Task,
} from '../../analysis/index.js';
import { defaultNodeFileSystemPort } from '../../infrastructure/index.js';
import { createBuiltinRuleRegistry } from '../../rules/index.js';
import { buildWorkerProgress } from './worker-progress.js';

interface ExecutionWorkerData {
  readonly rootDir: string;
  readonly tasks: Task[];
}

interface ExecutionWorkerError {
  readonly task: Task;
  readonly error: string;
}

interface FileBatchOutcome {
  readonly results: RuleResult[];
  readonly errors: ExecutionWorkerError[];
}

interface FileExecutionDeps {
  readonly context: ReturnType<typeof createAnalysisContext>;
  readonly ruleExecutor: ReturnType<typeof createRuleExecutor>;
  readonly postProgress: (progress: WorkerFileProgress) => void;
}

function createWorkerRuleExecutor(): ReturnType<typeof createRuleExecutor> {
  const registry = createBuiltinRuleRegistry();
  const adapter = createRuleExecutionAdapter(registry);
  return createRuleExecutor(
    adapter.executeBatchedRules,
    adapter.isRegisteredRule
  );
}

async function executeFileTasks(
  filePath: string,
  fileTasks: Task[],
  deps: FileExecutionDeps
): Promise<FileBatchOutcome> {
  const fileStart = performance.now();
  try {
    const batchResults = await executeBatchedTasks(fileTasks, deps.context, {
      ruleExecutor: deps.ruleExecutor,
    });
    deps.postProgress(
      buildWorkerProgress({
        filePath,
        taskCount: fileTasks.length,
        results: batchResults,
        duration: performance.now() - fileStart,
        typeAware: false,
      })
    );
    return { results: batchResults, errors: [] };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    deps.postProgress(
      buildWorkerProgress({
        filePath,
        taskCount: fileTasks.length,
        results: [],
        duration: performance.now() - fileStart,
        typeAware: false,
      })
    );
    return {
      results: [],
      errors: fileTasks.map((task) => ({ task, error: message })),
    };
  } finally {
    deps.context.evict(filePath);
  }
}

const main = async (): Promise<void> => {
  const ruleExecutor = createWorkerRuleExecutor();
  if (!parentPort) return;

  const port = parentPort;
  const { rootDir, tasks } = workerData as ExecutionWorkerData;
  const results: RuleResult[] = [];
  const errors: ExecutionWorkerError[] = [];
  const context = createAnalysisContext(rootDir, defaultNodeFileSystemPort);
  const tasksByFile = groupTasksByFile(tasks);

  for (const [filePath, fileTasks] of tasksByFile) {
    const outcome = await executeFileTasks(filePath, fileTasks, {
      context,
      ruleExecutor,
      postProgress: (progress) => port.postMessage(progress),
    });
    results.push(...outcome.results);
    errors.push(...outcome.errors);
  }

  port.postMessage({ results, errors });
};

void main();
