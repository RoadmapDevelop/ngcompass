import { debug, type RuleResult } from '../../core/index.js';
import { groupTasksByFile } from '../planning/index.js';

import type { AnalysisFileProgress, AnalysisOptions } from '../models/index.js';
import {
  createFailureIsolationPolicy,
  createMemoryPolicy,
  createRetryPolicy,
  type FailureIsolationPolicy,
  type MemoryPolicy,
  type RetryPolicy,
} from '../policies/index.js';
import type {
  ExecutionPlanSlice,
  ExecutionStrategy,
  ExecutionStrategyContext,
  ExecutionStrategyResult,
} from './contracts.js';
import {
  executeTypeAwareChunkInChildProcess,
  TypeAwareChildFailure,
  type TypeAwareChildFactory,
} from './type-aware-child-runner.js';
import {
  buildSubChunk,
  filterChunkToRemainingFiles,
  getTypeAwareFileConcurrency,
  getTypeScriptRootFiles,
  resolveTypeAwareContextFiles,
  type TypeAwareChunkWork,
} from './type-aware-chunking.js';

export {
  getTypeAwareFileConcurrency,
  getTypeScriptRootFiles,
  type TypeAwareChunkWork,
} from './type-aware-chunking.js';

const DEFAULT_TYPE_AWARE_CHUNK_SIZE = Number.MAX_SAFE_INTEGER;

export interface TypeAwareProcessStrategyOptions {
  readonly chunkSize?: number;
  readonly childFactory?: TypeAwareChildFactory;
  readonly childTimeoutMs?: number;
  readonly memoryPolicy?: MemoryPolicy;
  readonly retryPolicy?: RetryPolicy;
  readonly failureIsolationPolicy?: FailureIsolationPolicy;
}

/**
 * Executes type-aware (TypeScript Program / TypeChecker) task slices in isolated
 * child processes using dedicated MemoryPolicy, RetryPolicy, and FailureIsolationPolicy.
 */
export class TypeAwareProcessStrategy implements ExecutionStrategy {
  readonly id = 'type-aware-process';
  readonly capabilityClasses = ['type-aware'] as const;
  readonly priority = 10;

  private readonly chunkSize: number;
  private readonly childFactory?: TypeAwareChildFactory;
  private readonly childTimeoutMs?: number;
  private readonly memoryPolicy: MemoryPolicy;
  private readonly retryPolicy: RetryPolicy;
  private readonly failureIsolationPolicy?: FailureIsolationPolicy;

  constructor(options: TypeAwareProcessStrategyOptions = {}) {
    this.chunkSize = Math.max(
      1,
      options.chunkSize ?? DEFAULT_TYPE_AWARE_CHUNK_SIZE
    );
    this.childFactory = options.childFactory;
    this.childTimeoutMs = options.childTimeoutMs;
    this.memoryPolicy = options.memoryPolicy ?? createMemoryPolicy();
    this.retryPolicy = options.retryPolicy ?? createRetryPolicy();
    this.failureIsolationPolicy = options.failureIsolationPolicy;
  }

  supports(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): boolean {
    return (
      slice.capabilityClass === 'type-aware' && !context.options.skipTypeCheck
    );
  }

  async execute(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): Promise<ExecutionStrategyResult> {
    const start = performance.now();
    context.session.throwIfAborted();

    if (slice.tasks.length === 0 || context.options.skipTypeCheck) {
      return this.buildResult(slice, [], start);
    }

    const tasksByFile = groupTasksByFile(slice.tasks);
    const advisory = this.memoryPolicy.evaluatePreflightAdvisory(
      tasksByFile.size
    );
    if (advisory) context.options.onNotice?.(advisory);

    const programRootFiles =
      slice.programRootFiles ?? getTypeScriptRootFiles(slice.tasks);
    if (programRootFiles.length === 0) {
      debug(
        'engine',
        `Type-aware: no TypeScript roots among ${tasksByFile.size} files; nothing to type-check`
      );
      return this.buildResult(slice, [], start);
    }

    const buildProjectContext =
      slice.buildProjectContext ??
      slice.tasks.some((t) => !!t.needsProjectContext);
    const fileConcurrency = getTypeAwareFileConcurrency(
      context.options.typeAwareFileConcurrency,
      context.effectiveMaxWorkers
    );
    const projectFiles =
      slice.files && slice.files.length > 0
        ? slice.files
        : context.options.files && context.options.files.length > 0
          ? context.options.files
          : undefined;
    const isolation =
      this.failureIsolationPolicy ??
      createFailureIsolationPolicy({
        errorCollector: context.options.errorCollector,
        onFileSkipped: context.options.onFileSkipped,
        onNotice: context.options.onNotice,
      });

    const fileEntries = Array.from(tasksByFile.entries());
    const allResults: RuleResult[] = [];

    for (let i = 0; i < fileEntries.length; i += this.chunkSize) {
      context.session.throwIfAborted();
      const chunkEntries = fileEntries.slice(i, i + this.chunkSize);
      const chunkIndex = Math.floor(i / this.chunkSize) + 1;
      const chunk = buildSubChunk(
        chunkIndex,
        chunkEntries,
        buildProjectContext
      );

      debug(
        'engine',
        `Type-aware chunk ${chunk.index}: ${chunk.tasks.length} tasks across ${chunk.files.length} files`
      );

      const chunkResults = await this.runChunkWithResume(
        chunk,
        slice.rootDir,
        projectFiles,
        fileConcurrency,
        context.options,
        context.session.signal,
        isolation,
        context.onFileProgress
      );
      allResults.push(...chunkResults);
      context.notifyProgress?.(chunk.tasks.length);
    }

    return this.buildResult(slice, allResults, start);
  }

  private async runChunkWithResume(
    chunk: TypeAwareChunkWork,
    rootDir: string,
    projectFiles: ReadonlyArray<string> | undefined,
    fileConcurrency: number,
    options: AnalysisOptions,
    signal: AbortSignal,
    isolation: FailureIsolationPolicy,
    onFileProgress?: (event: AnalysisFileProgress) => void
  ): Promise<RuleResult[]> {
    const collected: RuleResult[] = [];
    const excluded = new Set<string>();
    let pending: TypeAwareChunkWork | null = chunk;

    while (pending) {
      if (signal.aborted) {
        throw signal.reason ?? new Error('Type-aware analysis aborted');
      }
      const current = pending;
      const contextFiles = resolveTypeAwareContextFiles(projectFiles, current);

      try {
        const results = await executeTypeAwareChunkInChildProcess({
          tasks: current.tasks,
          rootDir,
          files: contextFiles,
          programRootFiles: current.programRootFiles,
          buildProjectContext: current.buildProjectContext,
          fileConcurrency,
          options,
          signal,
          onFileProgress,
          childFactory: this.childFactory,
          childTimeoutMs: this.childTimeoutMs,
        });
        collected.push(...results);
        this.memoryPolicy.checkPressureAndCollect();
        return collected;
      } catch (error) {
        const failure =
          error instanceof TypeAwareChildFailure ? error : undefined;
        if (failure) {
          collected.push(...failure.partialResults);
          for (const file of failure.completedFiles) excluded.add(file);
        }

        const remaining = filterChunkToRemainingFiles(chunk, excluded);
        const decision = this.retryPolicy.decideChunkRecovery({
          aborted: failure?.reason === 'aborted' || signal.aborted,
          fileConcurrency,
          madeProgress: failure ? failure.completedFiles.size > 0 : false,
          remainingFiles: remaining?.files ?? [],
        });

        if (decision.kind === 'abort') throw error;
        if (decision.kind === 'done' || !remaining) return collected;

        if (decision.kind === 'quarantine-first') {
          excluded.add(decision.filePath);
          isolation.recordQuarantinedFile({
            filePath: decision.filePath,
            rootDir,
            reason: failure?.reason ?? 'crash',
          });
          pending = filterChunkToRemainingFiles(chunk, excluded);
        } else {
          pending = remaining;
        }

        this.memoryPolicy.checkPressureAndCollect();
      }
    }

    return collected;
  }

  private buildResult(
    slice: ExecutionPlanSlice,
    results: ReadonlyArray<RuleResult>,
    start: number
  ): ExecutionStrategyResult {
    return {
      strategyId: this.id,
      capabilityClass: slice.capabilityClass,
      results,
      parseErrors: [],
      durationMs: performance.now() - start,
    };
  }
}

export function createTypeAwareProcessStrategy(
  options?: TypeAwareProcessStrategyOptions
): ExecutionStrategy {
  return new TypeAwareProcessStrategy(options);
}
