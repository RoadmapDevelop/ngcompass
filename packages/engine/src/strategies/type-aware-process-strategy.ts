import { relative } from 'node:path';
import v8 from 'node:v8';

import {
  createInfrastructureError,
  debug,
  type RuleResult,
} from '@ngcompass/common';
import { groupTasksByFile } from '@ngcompass/planner';

import { requestGarbageCollectionUnderPressure } from '../analysis/runtime-memory.js';
import type { AnalysisFileProgress, AnalysisOptions } from '../models/index.js';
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
const PARENT_GC_PRESSURE_RATIO = 0.8;
const PREFLIGHT_ADVISORY_HEAP_GB = 4;
const PREFLIGHT_ADVISORY_FILE_COUNT = 600;

export interface TypeAwareProcessStrategyOptions {
  readonly chunkSize?: number;
  readonly childFactory?: TypeAwareChildFactory;
  readonly childTimeoutMs?: number;
}

/**
 * Executes type-aware (TypeScript Program / TypeChecker) task slices in isolated
 * child processes with chunking, poison-file quarantine, memory guards, and in-process fallback.
 */
export class TypeAwareProcessStrategy implements ExecutionStrategy {
  readonly id = 'type-aware-process';
  readonly capabilityClasses = ['type-aware'] as const;
  readonly priority = 10;

  private readonly chunkSize: number;
  private readonly childFactory?: TypeAwareChildFactory;
  private readonly childTimeoutMs?: number;

  constructor(options: TypeAwareProcessStrategyOptions = {}) {
    this.chunkSize = Math.max(
      1,
      options.chunkSize ?? DEFAULT_TYPE_AWARE_CHUNK_SIZE
    );
    this.childFactory = options.childFactory;
    this.childTimeoutMs = options.childTimeoutMs;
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
    emitTypeAwarePreflightNotice(tasksByFile.size, context.options.onNotice);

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
        requestGarbageCollectionUnderPressure(PARENT_GC_PRESSURE_RATIO);
        return collected;
      } catch (error) {
        const failure =
          error instanceof TypeAwareChildFailure ? error : undefined;
        if (failure?.reason === 'aborted' || signal.aborted) {
          throw error;
        }
        if (failure) {
          collected.push(...failure.partialResults);
          for (const file of failure.completedFiles) excluded.add(file);
        }

        const remaining = filterChunkToRemainingFiles(chunk, excluded);
        if (!remaining) return collected;

        const madeProgress = failure ? failure.completedFiles.size > 0 : false;
        if (fileConcurrency === 1 || !madeProgress) {
          const poisonFile = remaining.files[0];
          excluded.add(poisonFile);
          reportTypeAwareQuarantine(poisonFile, rootDir, error, options);
          pending = filterChunkToRemainingFiles(chunk, excluded);
        } else {
          pending = remaining;
        }

        requestGarbageCollectionUnderPressure(PARENT_GC_PRESSURE_RATIO);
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

const reportTypeAwareQuarantine = (
  filePath: string,
  rootDir: string,
  error: unknown,
  options: AnalysisOptions
): void => {
  const reason =
    error instanceof TypeAwareChildFailure ? error.reason : 'crash';
  const cause =
    reason === 'timeout' ? 'type-check timed out' : 'type-check failed';
  const relativePath = relative(rootDir, filePath) || filePath;
  const message = `Skipped ${relativePath} (${cause})`;
  options.onFileSkipped?.(filePath);
  options.onNotice?.(message);
  options.errorCollector?.record(
    createInfrastructureError('WorkerCrash', {
      filePath,
      cause: message,
      phase: 'engine',
      recoverable: true,
    })
  );
};

const emitTypeAwarePreflightNotice = (
  typeAwareFileCount: number,
  onNotice: ((message: string) => void) | undefined
): void => {
  if (!onNotice) return;
  const heapLimitGb = v8.getHeapStatistics().heap_size_limit / 1024 ** 3;
  if (heapLimitGb >= PREFLIGHT_ADVISORY_HEAP_GB) return;
  if (typeAwareFileCount < PREFLIGHT_ADVISORY_FILE_COUNT) return;
  const heap = heapLimitGb.toFixed(1);
  const count = typeAwareFileCount.toLocaleString();
  onNotice(
    `Large type-aware workload: ${count} files on a ${heap} GB heap built into a single TypeScript program. ` +
      `If analysis runs out of memory, raise it with NODE_OPTIONS=--max-old-space-size=8192 or run with --skip-type-check.`
  );
};
