import { relative } from 'node:path';

import {
  createInfrastructureError,
  type InfrastructureErrorCollector,
} from '../../core/index.js';

export type ExecutionErrorCategory =
  | 'user-config'
  | 'rule-failure'
  | 'internal-infrastructure'
  | 'aborted';

export interface QuarantineReportInput {
  readonly filePath: string;
  readonly rootDir: string;
  readonly reason: 'timeout' | 'crash' | 'spawn' | 'reported' | 'aborted';
}

export interface FailureIsolationPolicyOptions {
  readonly errorCollector?: InfrastructureErrorCollector;
  readonly onFileSkipped?: (filePath: string) => void;
  readonly onNotice?: (message: string) => void;
}

export interface FailureIsolationPolicy {
  classify(error: unknown): ExecutionErrorCategory;
  recordBatchFailure(filePath: string | undefined, error: unknown): void;
  recordCacheWriteFailure(error: unknown): void;
  recordQuarantinedFile(input: QuarantineReportInput): string;
}

/**
 * Classifies an execution error into domain-meaningful buckets (GUIDELINES.md §9)
 * so user/config errors, isolated rule failures, cancellations, and infrastructure
 * crashes are never conflated.
 */
export function classifyExecutionError(error: unknown): ExecutionErrorCategory {
  if (error instanceof Error) {
    if (error.name === 'AbortError' || /aborted|cancelled/i.test(error.message)) {
      return 'aborted';
    }
    if (
      error.name === 'ConfigError' ||
      error.name === 'ValidationError' ||
      error.name === 'ConfigurationError'
    ) {
      return 'user-config';
    }
    if (error.name === 'RuleExecutionError' || error.name === 'RuleError') {
      return 'rule-failure';
    }
  }
  return 'internal-infrastructure';
}

export function createFailureIsolationPolicy(
  options: FailureIsolationPolicyOptions = {}
): FailureIsolationPolicy {
  const { errorCollector, onFileSkipped, onNotice } = options;

  return {
    classify: classifyExecutionError,

    recordBatchFailure(filePath: string | undefined, error: unknown): void {
      const msg = error instanceof Error ? error.message : String(error);
      errorCollector?.record(
        createInfrastructureError('IOError', {
          filePath,
          cause: `Batch execution failed: ${msg}`,
          phase: 'engine',
          recoverable: true,
        })
      );
    },

    recordCacheWriteFailure(error: unknown): void {
      const msg = error instanceof Error ? error.message : String(error);
      errorCollector?.record(
        createInfrastructureError('IOError', {
          cause: `Failed to write analysis cache: ${msg}`,
          phase: 'engine',
          recoverable: true,
        })
      );
    },

    recordQuarantinedFile(input: QuarantineReportInput): string {
      const cause =
        input.reason === 'timeout'
          ? 'type-check timed out'
          : 'type-check failed';
      const relativePath =
        relative(input.rootDir, input.filePath) || input.filePath;
      const message = `Skipped ${relativePath} (${cause})`;
      onFileSkipped?.(input.filePath);
      onNotice?.(message);
      errorCollector?.record(
        createInfrastructureError('WorkerCrash', {
          filePath: input.filePath,
          cause: message,
          phase: 'engine',
          recoverable: true,
        })
      );
      return message;
    },
  };
}
