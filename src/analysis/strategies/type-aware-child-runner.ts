import { fork } from 'node:child_process';

import { debug, type RuleResult } from '../../core/index.js';
import type { Task } from '../planning/index.js';

import { isAnalysisFileProgress } from '../analysis/progress.js';
import type { AnalysisFileProgress, AnalysisOptions } from '../models/index.js';
import { createMemoryPolicy, createTimeoutPolicy } from '../policies/index.js';
import { executeLocalFileBatches } from './in-process-syntax-strategy.js';
import {
  hasIpcKind,
  isTypeAwareChildError,
  isTypeAwareFileResult,
  isTypeAwareFileStart,
  TypeAwareChildFailure,
  type TypeAwareChildFailureReason,
} from './type-aware-ipc.js';

export {
  computeAdaptiveFileBudget,
  resolveChildExecArgv,
  TypeAwareChildFailure,
  type TypeAwareChildFailureReason,
} from './type-aware-ipc.js';

export interface TypeAwareChildProcessLike {
  readonly stdout?: { on(event: 'data', listener: (data: unknown) => void): unknown } | null;
  readonly stderr?: { on(event: 'data', listener: (data: unknown) => void): unknown } | null;
  on(event: 'message', listener: (msg: unknown) => void): this;
  on(event: 'error', listener: (err: Error) => void): this;
  on(event: 'exit', listener: (code: number | null) => void): this;
  send(message: unknown): boolean;
  kill(): boolean;
  removeAllListeners(): this;
}

export type TypeAwareChildFactory = (
  workerPath: string,
  rootDir: string,
  execArgv: string[]
) => TypeAwareChildProcessLike;

export interface TypeAwareChildChunkParams {
  readonly tasks: ReadonlyArray<Task>;
  readonly rootDir: string;
  readonly files: ReadonlyArray<string>;
  readonly programRootFiles: ReadonlyArray<string>;
  readonly buildProjectContext: boolean;
  readonly fileConcurrency: number;
  readonly options: AnalysisOptions;
  readonly signal?: AbortSignal;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
  readonly childFactory?: TypeAwareChildFactory;
  readonly childTimeoutMs?: number;
}

export async function executeTypeAwareInProcess(
  params: Pick<
    TypeAwareChildChunkParams,
    | 'tasks'
    | 'rootDir'
    | 'files'
    | 'programRootFiles'
    | 'buildProjectContext'
    | 'fileConcurrency'
    | 'options'
    | 'signal'
    | 'onFileProgress'
  >
): Promise<RuleResult[]> {
  if (!params.options.createTypeAwareContext) {
    throw new Error(
      'createTypeAwareContext factory must be provided in AnalysisOptions for in-process type-aware execution'
    );
  }
  const context = params.options.createTypeAwareContext(
    params.rootDir,
    params.files,
    params.options.parserOptions,
    {
      buildProjectContext: params.buildProjectContext,
      programRootFiles: params.programRootFiles,
    }
  );
  try {
    await context.warmup();
    debug(
      'engine',
      `Phase 1 complete — TypeScript Program ready. Starting Phase 2: ${params.fileConcurrency} concurrent file batches.`
    );
    return await executeLocalFileBatches({
      tasks: params.tasks,
      context,
      concurrency: params.fileConcurrency,
      typeAware: true,
      errorCollector: params.options.errorCollector,
      ruleExecutor: params.options.ruleExecutor,
      signal: params.signal,
      onFileProgress: params.onFileProgress,
    });
  } finally {
    context.dispose();
  }
}

export async function executeTypeAwareChunkInChildProcess(
  params: TypeAwareChildChunkParams
): Promise<RuleResult[]> {
  const workerPath = params.options.typeAwareWorkerPath;
  if (!workerPath) {
    debug(
      'engine',
      'Type-aware child worker not found; falling back to in-process execution'
    );
    return executeTypeAwareInProcess(params);
  }

  const memoryPolicy = createMemoryPolicy();
  const timeoutPolicy = createTimeoutPolicy({
    explicitFileTimeoutMs: params.options.typeAwarePerFileTimeoutMs,
    childBuildTimeoutMs: params.childTimeoutMs,
  });
  const execArgv = memoryPolicy.resolveChildExecArgv();
  const spawnChild: TypeAwareChildFactory =
    params.childFactory ??
    ((path, cwd, argv) =>
      fork(path, [], {
        cwd,
        execArgv: argv,
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      }) as unknown as TypeAwareChildProcessLike);

  return new Promise<RuleResult[]>((resolve, reject) => {
    const child = spawnChild(workerPath, params.rootDir, execArgv);
    const watchdog = timeoutPolicy.createWatchdog();
    let settled = false;
    let inFlightFile: string | undefined;
    let observedFiles = 0;
    let maxObservedMs = 0;
    const streamed: RuleResult[] = [];
    const completedFiles = new Set<string>();

    const nextFileBudgetMs = (): number =>
      timeoutPolicy.computeFileBudgetMs(observedFiles, maxObservedMs);

    const cleanup = (): void => {
      watchdog.disarm();
      params.signal?.removeEventListener('abort', onAbort);
      child.removeAllListeners();
    };

    const failFast = (
      message: string,
      reason: TypeAwareChildFailureReason
    ): void => {
      if (settled) return;
      settled = true;
      cleanup();
      child.kill();
      reject(
        new TypeAwareChildFailure(
          message,
          reason,
          streamed.slice(),
          completedFiles
        )
      );
    };

    const onAbort = (): void => {
      const reason = params.signal?.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : reason
            ? String(reason)
            : 'Type-aware analysis aborted';
      failFast(msg, 'aborted');
    };

    if (params.signal?.aborted) {
      onAbort();
      return;
    }
    params.signal?.addEventListener('abort', onAbort, { once: true });

    const armWatchdog = (budgetMs: number, phase: string): void => {
      watchdog.arm(budgetMs, () => {
        const where = inFlightFile ? ` while analyzing "${inFlightFile}"` : '';
        failFast(
          `Type-aware ${phase} exceeded ${budgetMs / 1000}s${where}`,
          'timeout'
        );
      });
    };

    armWatchdog(timeoutPolicy.childBuildTimeoutMs, 'program build');

    child.stdout?.on('data', (data) =>
      debug('engine', `[type-aware-child] ${String(data).trim()}`)
    );
    child.stderr?.on('data', (data) =>
      debug('engine', `[type-aware-child:stderr] ${String(data).trim()}`)
    );

    child.on('message', (message: unknown) => {
      if (hasIpcKind(message, 'ready')) {
        armWatchdog(nextFileBudgetMs(), 'file analysis');
      } else if (isTypeAwareFileStart(message)) {
        inFlightFile = message.filePath;
        armWatchdog(nextFileBudgetMs(), 'file analysis');
      } else if (isAnalysisFileProgress(message)) {
        observedFiles++;
        maxObservedMs = Math.max(maxObservedMs, message.duration);
        params.onFileProgress?.(message);
        armWatchdog(nextFileBudgetMs(), 'file analysis');
      } else if (isTypeAwareFileResult(message)) {
        streamed.push(...message.results);
        completedFiles.add(message.filePath);
        if (inFlightFile === message.filePath) inFlightFile = undefined;
        armWatchdog(nextFileBudgetMs(), 'file analysis');
      } else if (hasIpcKind(message, 'complete')) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(streamed);
      } else if (isTypeAwareChildError(message)) {
        failFast(message.error, 'reported');
      }
    });

    child.on('error', (error) => failFast(error.message, 'spawn'));
    child.on('exit', (code) =>
      failFast(
        `Type-aware child process exited before completion with code ${code}`,
        'crash'
      )
    );

    child.send({
      rootDir: params.rootDir,
      tasks: params.tasks,
      files: params.files,
      programRootFiles: params.programRootFiles,
      parserOptions: params.options.parserOptions,
      buildProjectContext: params.buildProjectContext,
      fileConcurrency: params.fileConcurrency,
    });
  });
}
