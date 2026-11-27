import type { CacheContext } from '@ngcompass/cache';
import type {
  InfrastructureErrorCollector,
  ParserOptions,
} from '@ngcompass/common';
import type { AnalysisFileProgress } from './progress.js';
import type { AnalysisSession } from './analysis-session.js';
import type { RuleExecutor } from './rule-executor.js';

export interface AnalysisOptions {
  readonly rootDir: string;

  readonly cache?: CacheContext;

  readonly debug?: boolean;

  readonly maxWorkers?: number;

  readonly parallelThreshold?: number;

  readonly errorCollector?: InfrastructureErrorCollector;

  readonly files?: ReadonlyArray<string>;

  readonly parserOptions?: ParserOptions;

  readonly typeAwareFileConcurrency?: number;

  readonly typeAwarePerFileTimeoutMs?: number;

  readonly skipTypeCheck?: boolean;

  /** Injected worker thread entrypoint path for parallel syntax execution. */
  readonly executionWorkerPath?: string;

  /** Injected child-process entrypoint path for isolated type-aware execution. */
  readonly typeAwareWorkerPath?: string;

  /** Explicit per-run RuleExecutor instance (eliminates global mutable executor state). */
  readonly ruleExecutor?: RuleExecutor;

  /** Optional per-run AnalysisSession owning ephemeral caches and abort lifecycle. */
  readonly session?: AnalysisSession;

  /** Optional AbortSignal for cancelling the analysis run cleanly. */
  readonly signal?: AbortSignal;

  readonly onProgress?: (completed: number, total: number) => void;

  readonly onFileProgress?: (event: AnalysisFileProgress) => void;

  readonly onNotice?: (message: string) => void;

  readonly onFileSkipped?: (filePath: string) => void;
}
