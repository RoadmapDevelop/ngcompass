import {
  createInfrastructureError,
  debug,
  InfrastructureErrorCollector,
  RuleFailure,
  RuleResult,
  RuleSeverity,
  SerializationError,
  stableSerialize,
} from '../../core/index.js';
import type { Task } from '../planning/index.js';

import {
  RuleContextFactory,
  
} from '../context/rule-context-factory.js';
import type { ExecutionContext } from '../models/index.js';
import {
  NOOP_RULE_EXECUTOR,
  type RuleExecutor,
} from './rule-executor.js';

interface TaskBatch {
  options: Record<string, unknown>;
  ruleNames: string[];
  taskIds: string[];
  severities: Map<string, RuleSeverity>;
}

export interface ExecuteBatchedTasksOptions {
  readonly errorCollector?: InfrastructureErrorCollector;
  readonly ruleExecutor?: RuleExecutor;
}

interface BatchRunContext {
  readonly tasks: ReadonlyArray<Task>;
  readonly filePath: string;
  readonly factory: RuleContextFactory;
  readonly errorCollector?: InfrastructureErrorCollector;
  readonly ruleExecutor: RuleExecutor;
}

function groupTasksIntoBatches(
  tasks: ReadonlyArray<Task>,
  activeExecutor: RuleExecutor,
  errorCollector: InfrastructureErrorCollector | undefined
): { readonly batches: Map<string, TaskBatch>; readonly skipped: RuleResult[] } {
  const batches = new Map<string, TaskBatch>();
  const skipped: RuleResult[] = [];

  for (const task of tasks) {
    if (!activeExecutor.hasRule(task.ruleName)) {
      debug(
        'engine',
        `Skipping task ${task.taskId}: Rule "${task.ruleName}" not registered in engine.`
      );
      skipped.push({ ruleName: task.ruleName, taskId: task.taskId, failures: [] });
      continue;
    }

    const optionsKey = serializeOptions(task, errorCollector);
    if (optionsKey === null) {
      skipped.push({ ruleName: task.ruleName, taskId: task.taskId, failures: [] });
      continue;
    }

    const batch =
      batches.get(optionsKey) ??
      createBatch(task.options as Record<string, unknown>);
    batch.ruleNames.push(task.ruleName);
    batch.taskIds.push(task.taskId);
    batch.severities.set(task.ruleName, task.severity);
    batches.set(optionsKey, batch);
  }

  return { batches, skipped };
}

export async function executeBatchedTasks(
  tasks: ReadonlyArray<Task>,
  context: ExecutionContext,
  options: ExecuteBatchedTasksOptions = {}
): Promise<RuleResult[]> {
  if (tasks.length === 0) return [];

  const activeExecutor: RuleExecutor = options.ruleExecutor ?? NOOP_RULE_EXECUTOR;
  const { batches, skipped } = groupTasksIntoBatches(
    tasks,
    activeExecutor,
    options.errorCollector
  );
  const runCtx: BatchRunContext = {
    tasks,
    filePath: tasks[0].filePath,
    factory: new RuleContextFactory(context),
    errorCollector: options.errorCollector,
    ruleExecutor: activeExecutor,
  };

  const results: RuleResult[] = [...skipped];
  for (const batch of batches.values()) {
    results.push(...(await runBatch(batch, runCtx)));
  }
  return results;
}

const createBatch = (options: Record<string, unknown>): TaskBatch => ({
  options,
  ruleNames: [],
  taskIds: [],
  severities: new Map(),
});

const serializeOptions = (
  task: Task,
  errorCollector: InfrastructureErrorCollector | undefined
): string | null => {
  try {
    return stableSerialize(task.options || {});
  } catch (serErr) {
    const msg =
      serErr instanceof SerializationError ? serErr.message : String(serErr);
    debug(
      'engine',
      `Skipping task ${task.taskId}: failed to serialize options — ${msg}`
    );
    errorCollector?.record(
      createInfrastructureError('SerializationError', {
        cause: msg,
        phase: 'engine',
        recoverable: true,
      })
    );
    return null;
  }
};

const runBatch = async (
  batch: TaskBatch,
  runCtx: BatchRunContext
): Promise<RuleResult[]> => {
  const { tasks, filePath, factory, errorCollector, ruleExecutor } = runCtx;
  try {
    const batchTaskIdSet = new Set(batch.taskIds);
    const needsTemplate = tasks.some(
      (t) => batchTaskIdSet.has(t.taskId) && t.inputs.template?.needsAst
    );

    const ruleContext = await factory.build(
      filePath,
      batch.options,
      needsTemplate
    );
    const batchResults = ruleExecutor.executeBatch(
      batch.ruleNames,
      ruleContext
    );

    return mapBatchResults(batch, batchResults);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    debug('engine', `Failed to execute batch for ${filePath}: ${msg}`);
    errorCollector?.record(
      createInfrastructureError('ParseError', {
        filePath,
        cause: msg,
        phase: 'engine',
        recoverable: true,
      })
    );
    return batch.ruleNames.map((ruleName, i) => ({
      ruleName,
      failures: [],
      taskId: batch.taskIds[i],
    }));
  }
};

const mapBatchResults = (
  batch: TaskBatch,
  batchResults: ReadonlyArray<RuleResult>
): RuleResult[] => {
  const taskIdsByRule = new Map<string, { ids: string[]; cursor: number }>();
  for (let i = 0; i < batch.ruleNames.length; i++) {
    const name = batch.ruleNames[i];
    const entry = taskIdsByRule.get(name);
    if (entry) entry.ids.push(batch.taskIds[i]);
    else taskIdsByRule.set(name, { ids: [batch.taskIds[i]], cursor: 0 });
  }

  const mapped: RuleResult[] = [];
  for (const result of batchResults) {
    const configuredSeverity = batch.severities.get(result.ruleName);
    const finalResult = configuredSeverity
      ? {
          ...result,
          failures: result.failures.map(
            (f: RuleFailure): RuleFailure => ({
              ...f,
              severity: configuredSeverity,
            })
          ),
        }
      : result;

    const entry = taskIdsByRule.get(result.ruleName);
    if (entry && entry.cursor < entry.ids.length) {
      mapped.push({ ...finalResult, taskId: entry.ids[entry.cursor++] });
    } else {
      mapped.push(finalResult);
    }
  }
  return mapped;
};
