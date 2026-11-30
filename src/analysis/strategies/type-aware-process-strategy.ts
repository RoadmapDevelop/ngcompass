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

interface ChunkRunSettings {
  readonly rootDir: string;
  readonly projectFiles: ReadonlyArray<string> | undefined;
  readonly buildProjectContext: boolean;
  readonly fileConcurrency: number;
  readonly options: AnalysisOptions;
  readonly signal: AbortSignal;
  readonly isolation: FailureIsolationPolicy;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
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
    const advisory = this.memoryPolicy.evaluatePreflightAdvisory(tasksByFile.size);
    if (advisory) context.options.onNotice?.(advisory);

    const programRootFiles = slice.programRootFiles ?? getTypeScriptRootFiles(slice.tasks);
    if (programRootFiles.length === 0) {
      debug('engine', `Type-aware: no TypeScript roots among ${tasksByFile.size} files; nothing to type-check`);
      return this.buildResult(slice, [], start);
    }

    const runSettings = this.resolveRunSettings(slice, context);
    const fileEntries = Array.from(tasksByFile.entries());
    const allResults: RuleResult[] = [];

    for (let i = 0; i < fileEntries.length; i += this.chunkSize) {
      context.session.throwIfAborted();
      const chunk = buildSubChunk(
        Math.floor(i / this.chunkSize) + 1,
        fileEntries.slice(i, i + this.chunkSize),
        runSettings.buildProjectContext
      );
      debug('engine', `Type-aware chunk ${chunk.index}: ${chunk.tasks.length} tasks across ${chunk.files.length} files`);
      allResults.push(...(await this.runChunkWithResume(chunk, runSettings)));
      context.notifyProgress?.(chunk.tasks.length);
    }

    return this.buildResult(slice, allResults, start);
  }

  private resolveRunSettings(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): ChunkRunSettings {
    const projectFiles =
      slice.files && slice.files.length > 0
        ? slice.files
        : context.options.files && context.options.files.length > 0
          ? context.options.files
          : undefined;
    return {
      rootDir: slice.rootDir,
      projectFiles,
      buildProjectContext:
        slice.buildProjectContext ?? slice.tasks.some((t) => !!t.needsProjectContext),
      fileConcurrency: getTypeAwareFileConcurrency(
        context.options.typeAwareFileConcurrency,
        context.effectiveMaxWorkers
      ),
      options: context.options,
      signal: context.session.signal,
      isolation:
        this.failureIsolationPolicy ??
        createFailureIsolationPolicy({
          errorCollector: context.options.errorCollector,
          onFileSkipped: context.options.onFileSkipped,
          onNotice: context.options.onNotice,
        }),
      onFileProgress: context.onFileProgress,
    };
  }

  private async runChunkWithResume(
    chunk: TypeAwareChunkWork,
    settings: ChunkRunSettings
  ): Promise<RuleResult[]> {
    const collected: RuleResult[] = [];
    const excluded = new Set<string>();
    let pending: TypeAwareChunkWork | null = chunk;

    while (pending) {
      if (settings.signal.aborted) {
        throw settings.signal.reason ?? new Error('Type-aware analysis aborted');
      }
      try {
        const results = await executeTypeAwareChunkInChildProcess({
          tasks: pending.tasks,
          rootDir: settings.rootDir,
          files: resolveTypeAwareContextFiles(settings.projectFiles, pending),
          programRootFiles: pending.programRootFiles,
          buildProjectContext: pending.buildProjectContext,
          fileConcurrency: settings.fileConcurrency,
          options: settings.options,
          signal: settings.signal,
          onFileProgress: settings.onFileProgress,
          childFactory: this.childFactory,
          childTimeoutMs: this.childTimeoutMs,
        });
        collected.push(...results);
        this.memoryPolicy.checkPressureAndCollect();
        return collected;
      } catch (error) {
        pending = this.recoverFromChunkError(error, { chunk, settings, collected, excluded });
        this.memoryPolicy.checkPressureAndCollect();
      }
    }
    return collected;
  }

  private collectPartialFailure(
    error: unknown,
    collected: RuleResult[],
    excluded: Set<string>
  ): TypeAwareChildFailure | undefined {
    if (!(error instanceof TypeAwareChildFailure)) return undefined;
    collected.push(...error.partialResults);
    for (const file of error.completedFiles) excluded.add(file);
    return error;
  }

  private recoverFromChunkError(
    error: unknown,
    state: {
      readonly chunk: TypeAwareChunkWork;
      readonly settings: ChunkRunSettings;
      readonly collected: RuleResult[];
      readonly excluded: Set<string>;
    }
  ): TypeAwareChunkWork | null {
    const failure = this.collectPartialFailure(error, state.collected, state.excluded);
    const remaining = filterChunkToRemainingFiles(state.chunk, state.excluded);
    const decision = this.retryPolicy.decideChunkRecovery({
      aborted: failure?.reason === 'aborted' || state.settings.signal.aborted,
      fileConcurrency: state.settings.fileConcurrency,
      madeProgress: Boolean(failure && failure.completedFiles.size > 0),
      remainingFiles: remaining?.files ?? [],
    });

    if (decision.kind === 'abort') throw error;
    if (decision.kind === 'done' || !remaining) return null;
    if (decision.kind !== 'quarantine-first') return remaining;

    state.excluded.add(decision.filePath);
    state.settings.isolation.recordQuarantinedFile({
      filePath: decision.filePath,
      rootDir: state.settings.rootDir,
      reason: failure?.reason ?? 'crash',
    });
    return filterChunkToRemainingFiles(state.chunk, state.excluded);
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
