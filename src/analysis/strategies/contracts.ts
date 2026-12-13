import type { ParseError, RuleResult } from '../../core/index.js';
import type { Task } from '../planning/index.js';

import type {
  AnalysisFileProgress,
  AnalysisOptions,
  AnalysisSession,
} from '../models/index.js';

/** Capability class used to route planned task slices to an execution strategy. */
export type ExecutionCapabilityClass = 'syntax' | 'type-aware' | 'project';

/**
 * Cohesive slice of planned tasks sharing a capability class and execution scope.
 */
export interface ExecutionPlanSlice {
  readonly capabilityClass: ExecutionCapabilityClass;
  readonly tasks: ReadonlyArray<Task>;
  readonly rootDir: string;
  readonly files?: ReadonlyArray<string>;
  readonly programRootFiles?: ReadonlyArray<string>;
  readonly buildProjectContext?: boolean;
}

/**
 * Runtime context supplied by the coordinator to an ExecutionStrategy.
 */
export interface ExecutionStrategyContext {
  readonly options: AnalysisOptions;
  readonly session: AnalysisSession;
  readonly effectiveMaxWorkers: number;
  readonly parallelThreshold: number;
  readonly startTime: number;
  readonly notifyProgress?: (delta: number) => void;
  readonly onFileProgress?: (event: AnalysisFileProgress) => void;
}

/**
 * Structured output returned by executing one ExecutionPlanSlice.
 */
export interface ExecutionStrategyResult {
  readonly strategyId: string;
  readonly capabilityClass: ExecutionCapabilityClass;
  readonly results: ReadonlyArray<RuleResult>;
  readonly parseErrors: ReadonlyArray<ParseError>;
  readonly durationMs: number;
}

/**
 * Pluggable strategy responsible for executing a planned task slice.
 */
export interface ExecutionStrategy {
  readonly id: string;
  readonly capabilityClasses: ReadonlyArray<ExecutionCapabilityClass>;
  readonly priority?: number;
  supports(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): boolean;
  execute(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): Promise<ExecutionStrategyResult>;
}
