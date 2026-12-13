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

type InProcessTypeAwareParams = Pick<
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
>;

export async function executeTypeAwareInProcess(
  params: InProcessTypeAwareParams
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

interface ChildRunState {
  settled: boolean;
  inFlightFile: string | undefined;
  observedFiles: number;
  maxObservedMs: number;
  readonly streamed: RuleResult[];
  readonly completedFiles: Set<string>;
}

interface ChildRunControls {
  readonly state: ChildRunState;
  readonly armFileWatchdog: () => void;
  readonly failFast: (message: string, reason: TypeAwareChildFailureReason) => void;
  readonly complete: () => void;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
}

function handleChildIpcMessage(message: unknown, controls: ChildRunControls): void {
  const { state, armFileWatchdog, failFast, complete, onFileProgress } = controls;
  if (hasIpcKind(message, 'ready')) {
    armFileWatchdog();
  } else if (isTypeAwareFileStart(message)) {
    state.inFlightFile = message.filePath;
    armFileWatchdog();
  } else if (isAnalysisFileProgress(message)) {
    state.observedFiles++;
    state.maxObservedMs = Math.max(state.maxObservedMs, message.duration);
    onFileProgress?.(message);
    armFileWatchdog();
  } else if (isTypeAwareFileResult(message)) {
    state.streamed.push(...message.results);
    state.completedFiles.add(message.filePath);
    if (state.inFlightFile === message.filePath) state.inFlightFile = undefined;
    armFileWatchdog();
  } else if (hasIpcKind(message, 'complete')) {
    complete();
  } else if (isTypeAwareChildError(message)) {
    failFast(message.error, 'reported');
  }
}

function toAbortMessage(signal: AbortSignal | undefined): string {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason.message;
  return reason ? String(reason) : 'Type-aware analysis aborted';
}

function bindChildProcessStreams(
  child: TypeAwareChildProcessLike,
  controls: ChildRunControls
): void {
  child.stdout?.on('data', (data) =>
    debug('engine', `[type-aware-child] ${String(data).trim()}`)
  );
  child.stderr?.on('data', (data) =>
    debug('engine', `[type-aware-child:stderr] ${String(data).trim()}`)
  );
  child.on('message', (message: unknown) => handleChildIpcMessage(message, controls));
  child.on('error', (error) => controls.failFast(error.message, 'spawn'));
  child.on('exit', (code) =>
    controls.failFast(
      `Type-aware child process exited before completion with code ${code}`,
      'crash'
    )
  );
}

interface ChildExecutionSetup {
  readonly child: TypeAwareChildProcessLike;
  readonly params: TypeAwareChildChunkParams;
  readonly timeoutPolicy: ReturnType<typeof createTimeoutPolicy>;
  readonly resolve: (results: RuleResult[]) => void;
  readonly reject: (error: Error) => void;
}

function createChildRunState(): ChildRunState {
  return {
    settled: false,
    inFlightFile: undefined,
    observedFiles: 0,
    maxObservedMs: 0,
    streamed: [],
    completedFiles: new Set(),
  };
}

function wireChildProcessExecution(setup: ChildExecutionSetup): void {
  const { child, params, timeoutPolicy, resolve, reject } = setup;
  const watchdog = timeoutPolicy.createWatchdog();
  const state = createChildRunState();
  const onAbort = (): void => failFast(toAbortMessage(params.signal), 'aborted');
  const cleanup = (): void => {
    watchdog.disarm();
    params.signal?.removeEventListener('abort', onAbort);
    child.removeAllListeners();
  };
  const failFast = (message: string, reason: TypeAwareChildFailureReason): void => {
    if (state.settled) return;
    state.settled = true;
    cleanup();
    child.kill();
    reject(new TypeAwareChildFailure(message, { reason, partialResults: state.streamed.slice(), completedFiles: state.completedFiles }));
  };
  const armWatchdog = (budgetMs: number, phase: string): void =>
    watchdog.arm(budgetMs, () => {
      const where = state.inFlightFile ? ` while analyzing "${state.inFlightFile}"` : '';
      failFast(`Type-aware ${phase} exceeded ${budgetMs / 1000}s${where}`, 'timeout');
    });

  if (params.signal?.aborted) { onAbort(); return; }
  params.signal?.addEventListener('abort', onAbort, { once: true });
  armWatchdog(timeoutPolicy.childBuildTimeoutMs, 'program build');
  bindChildProcessStreams(child, {
    state,
    armFileWatchdog: () => armWatchdog(timeoutPolicy.computeFileBudgetMs(state.observedFiles, state.maxObservedMs), 'file analysis'),
    failFast,
    complete: () => {
      if (state.settled) return;
      state.settled = true;
      cleanup();
      resolve(state.streamed);
    },
    onFileProgress: params.onFileProgress,
  });
}

function sendChunkPayload(
  child: TypeAwareChildProcessLike,
  params: TypeAwareChildChunkParams
): void {
  child.send({
    rootDir: params.rootDir,
    tasks: params.tasks,
    files: params.files,
    programRootFiles: params.programRootFiles,
    parserOptions: params.options.parserOptions,
    buildProjectContext: params.buildProjectContext,
    fileConcurrency: params.fileConcurrency,
  });
}

function runSpawnedTypeAwareChild(
  child: TypeAwareChildProcessLike,
  params: TypeAwareChildChunkParams,
  timeoutPolicy: ReturnType<typeof createTimeoutPolicy>
): Promise<RuleResult[]> {
  return new Promise<RuleResult[]>((resolve, reject) => {
    wireChildProcessExecution({ child, params, timeoutPolicy, resolve, reject });
    if (!params.signal?.aborted) sendChunkPayload(child, params);
  });
}

export async function executeTypeAwareChunkInChildProcess(
  params: TypeAwareChildChunkParams
): Promise<RuleResult[]> {
  const workerPath = params.options.typeAwareWorkerPath;
  if (!workerPath) {
    debug('engine', 'Type-aware child worker not found; falling back to in-process execution');
    return executeTypeAwareInProcess(params);
  }

  const execArgv = createMemoryPolicy().resolveChildExecArgv();
  const timeoutPolicy = createTimeoutPolicy({
    explicitFileTimeoutMs: params.options.typeAwarePerFileTimeoutMs,
    childBuildTimeoutMs: params.childTimeoutMs,
  });
  const spawnChild: TypeAwareChildFactory =
    params.childFactory ??
    ((path, cwd, argv) =>
      fork(path, [], {
        cwd,
        execArgv: argv,
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      }) as unknown as TypeAwareChildProcessLike);

  return runSpawnedTypeAwareChild(
    spawnChild(workerPath, params.rootDir, execArgv),
    params,
    timeoutPolicy
  );
}
