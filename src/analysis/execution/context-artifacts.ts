/**
 * @fileoverview Builds typed capability artifact maps and execution telemetry
 * helpers for native RuleDefinition single-pass execution (ARC-26).
 */
import {
  SOURCE_TEXT_CAPABILITY,
  STYLE_AST_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  createInfrastructureError,
  type FrameworkArtifactBuilder,
  type InfrastructureErrorCollector,
  type RuleContext,
  type SourceTextArtifact,
  type TypeScriptAstArtifact,
} from '../../core/index.js';
import type { PerformanceReport, RuleTiming } from '../models/index.js';

export const TEMPLATE_AST_CAPABILITY_ID = 'angular.template.ast';
export const TYPE_CHECKER_CAPABILITY_ID = 'angular.type-checker';
const PROJECT_CAPABILITY_ID = 'angular.project';
const COMPONENT_GRAPH_CAPABILITY_ID = 'angular.component-graph';

const EMPTY_PROJECT_DESCRIPTOR = Object.freeze({
  projectId: '',
  workspaceRoot: '',
  root: '',
  sourceRoot: '',
  configHash: '',
  tsFiles: [] as readonly string[],
  htmlFiles: [] as readonly string[],
  styleFiles: [] as readonly string[],
  tags: [] as readonly string[],
});

function attachDefaultFrameworkArtifacts(
  artifacts: Map<string, unknown>,
  context: RuleContext
): void {
  if (context.template) {
    artifacts.set(TEMPLATE_AST_CAPABILITY_ID, {
      filePath: context.templateFilePath ?? context.filePath,
      ast: context.template,
    });
  }
  if (context.typeChecker || context.angularTypes) {
    artifacts.set(TYPE_CHECKER_CAPABILITY_ID, {
      typeChecker: context.typeChecker,
      angularTypes: context.angularTypes,
    });
  }
  if (context.project || context.crossRef) {
    artifacts.set(PROJECT_CAPABILITY_ID, {
      project: EMPTY_PROJECT_DESCRIPTOR,
      projectContext: context.project,
      crossRef: context.crossRef,
    });
  }
  if (context.project?.componentGraph) {
    artifacts.set(COMPONENT_GRAPH_CAPABILITY_ID, context.project.componentGraph);
  }
}

export function buildArtifactsFromRuleContext(
  context: RuleContext,
  frameworkArtifactBuilder?: FrameworkArtifactBuilder
): ReadonlyMap<string, unknown> {
  const artifacts = new Map<string, unknown>();
  artifacts.set(SOURCE_TEXT_CAPABILITY.id, {
    filePath: context.filePath,
    content: context.fileContent,
    locator: context.locator,
  } satisfies SourceTextArtifact);

  if (context.program || context.sourceFile) {
    artifacts.set(TYPESCRIPT_AST_CAPABILITY.id, {
      filePath: context.filePath,
      program: context.program,
      sourceFile: context.sourceFile,
    } satisfies TypeScriptAstArtifact);
  }
  if (context.style) {
    artifacts.set(STYLE_AST_CAPABILITY.id, {
      filePath: context.filePath,
      ast: context.style,
    });
  }

  if (frameworkArtifactBuilder) {
    for (const [key, value] of frameworkArtifactBuilder(context)) {
      artifacts.set(key, value);
    }
    return artifacts;
  }

  attachDefaultFrameworkArtifacts(artifacts, context);
  return artifacts;
}

export function buildTemplateArtifacts(
  baseArtifacts: ReadonlyMap<string, unknown>,
  context?: RuleContext
): ReadonlyMap<string, unknown> {
  if (
    !context?.templateFilePath ||
    !context.templateFileContent ||
    !context.templateLocator
  ) {
    return baseArtifacts;
  }
  const next = new Map(baseArtifacts);
  next.set(SOURCE_TEXT_CAPABILITY.id, {
    filePath: context.templateFilePath,
    content: context.templateFileContent,
    locator: context.templateLocator,
  } satisfies SourceTextArtifact);
  return next;
}

export interface RuleExecutionErrorDetails {
  readonly ruleId: string;
  readonly error: unknown;
  readonly stage: string;
}

export function recordRuleExecutionError(
  errorCollector: InfrastructureErrorCollector | undefined,
  details: RuleExecutionErrorDetails
): void {
  const { ruleId, error, stage } = details;
  errorCollector?.record(
    createInfrastructureError('RuleExecutionError', {
      cause: `Rule ${ruleId} failed${stage}: ${error instanceof Error ? error.message : String(error)}`,
      recoverable: true,
      phase: 'engine',
      details: {
        ruleName: ruleId,
        errorName: error instanceof Error ? error.name : undefined,
      },
    })
  );
}

export function recordRuleTiming(
  timings: Map<string, RuleTiming>,
  ruleId: string,
  elapsed: number
): void {
  const timing = timings.get(ruleId);
  if (timing) {
    timing.totalMs += elapsed;
    timing.invocations++;
  }
}

export function createEmptyPerformanceReport(): PerformanceReport {
  return {
    traversalMs: 0,
    nodesVisited: 0,
    ruleTimings: [],
    cacheStats: { hits: 0, misses: 0 },
    budgetViolations: [],
    hasBudgetViolations: false,
  };
}
