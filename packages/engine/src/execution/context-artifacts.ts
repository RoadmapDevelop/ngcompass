/**
 * @fileoverview Builds typed capability artifact maps and execution telemetry
 * helpers for native RuleDefinition single-pass execution (ARC-26).
 */
import {
  ANGULAR_COMPONENT_GRAPH_CAPABILITY,
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  type AngularProjectDescriptor,
  type AngularTemplateAstArtifact,
} from '@ngcompass/ast';
import {
  SOURCE_TEXT_CAPABILITY,
  STYLE_AST_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  createInfrastructureError,
  type InfrastructureErrorCollector,
  type RuleContext,
  type SourceTextArtifact,
  type TypeScriptAstArtifact,
} from '@ngcompass/common';
import type { PerformanceReport, RuleTiming } from '../models/index.js';

const EMPTY_PROJECT_DESCRIPTOR: AngularProjectDescriptor = Object.freeze({
  projectId: '',
  workspaceRoot: '',
  root: '',
  sourceRoot: '',
  configHash: '',
  tsFiles: [],
  htmlFiles: [],
  styleFiles: [],
  tags: [],
});

export function buildArtifactsFromRuleContext(
  context: RuleContext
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
  if (context.template) {
    artifacts.set(ANGULAR_TEMPLATE_AST_CAPABILITY.id, {
      filePath: context.templateFilePath ?? context.filePath,
      ast: context.template,
    } satisfies AngularTemplateAstArtifact);
  }
  if (context.typeChecker || context.angularTypes) {
    artifacts.set(ANGULAR_TYPE_CHECKER_CAPABILITY.id, {
      typeChecker: context.typeChecker,
      angularTypes: context.angularTypes,
    });
  }
  if (context.project || context.crossRef) {
    artifacts.set(ANGULAR_PROJECT_CAPABILITY.id, {
      project: EMPTY_PROJECT_DESCRIPTOR,
      projectContext: context.project,
      crossRef: context.crossRef,
    });
  }
  if (context.project?.componentGraph) {
    artifacts.set(
      ANGULAR_COMPONENT_GRAPH_CAPABILITY.id,
      context.project.componentGraph
    );
  }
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

export function recordRuleExecutionError(
  errorCollector: InfrastructureErrorCollector | undefined,
  ruleId: string,
  error: unknown,
  stage: string
): void {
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
