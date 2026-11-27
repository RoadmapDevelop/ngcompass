import { debug } from '../../core/index.js';

import type {
  ExecutionPlanSlice,
  ExecutionStrategy,
  ExecutionStrategyContext,
  ExecutionStrategyResult,
} from './contracts.js';
import {
  createTypeAwareProcessStrategy,
  type TypeAwareProcessStrategyOptions,
} from './type-aware-process-strategy.js';

export interface ProjectAnalysisStrategyOptions
  extends TypeAwareProcessStrategyOptions {
  readonly delegate?: ExecutionStrategy;
}

/**
 * Executes project-scoped and cross-file analysis slices requiring ProjectContext
 * (import graph, component/module graph, and shared TypeScript Program).
 */
export class ProjectAnalysisStrategy implements ExecutionStrategy {
  readonly id = 'project-analysis';
  readonly capabilityClasses = ['project'] as const;
  readonly priority = 10;

  private readonly delegate: ExecutionStrategy;

  constructor(options: ProjectAnalysisStrategyOptions = {}) {
    this.delegate =
      options.delegate ?? createTypeAwareProcessStrategy(options);
  }

  supports(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): boolean {
    return (
      slice.capabilityClass === 'project' && !context.options.skipTypeCheck
    );
  }

  async execute(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): Promise<ExecutionStrategyResult> {
    const start = performance.now();
    context.session.throwIfAborted();

    if (slice.tasks.length === 0 || context.options.skipTypeCheck) {
      return {
        strategyId: this.id,
        capabilityClass: 'project',
        results: [],
        parseErrors: [],
        durationMs: performance.now() - start,
      };
    }

    const projectFiles =
      slice.files && slice.files.length > 0
        ? slice.files
        : context.options.files;

    debug(
      'engine',
      `Running project-scoped analysis on ${slice.tasks.length} tasks (project files: ${projectFiles?.length ?? 0})`
    );

    const delegated = await this.delegate.execute(
      {
        ...slice,
        capabilityClass: 'type-aware',
        files: projectFiles,
        buildProjectContext: true,
      },
      context
    );

    return {
      ...delegated,
      strategyId: this.id,
      capabilityClass: 'project',
      durationMs: performance.now() - start,
    };
  }
}

export function createProjectAnalysisStrategy(
  options?: ProjectAnalysisStrategyOptions
): ExecutionStrategy {
  return new ProjectAnalysisStrategy(options);
}
