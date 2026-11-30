/**
 * @fileoverview Framework-neutral analysis kernel runner (ARC-12).
 *
 * Executes: detect -> loadProject -> capability planning -> deduplicated
 * artifact materialization -> RuleDefinition execution -> deterministic CoreAnalysisResult.
 * Contains ZERO Angular, built-in rules, or direct node:fs imports.
 */
import {
  createStyleAstProvider,
  createTypeScriptAstProvider,
} from '../../languages/index.js';
import {
  CORE_CAPABILITIES,
  Locator,
  SOURCE_TEXT_CAPABILITY,
  createCapabilityRegistry,
  runRuleDefinitionOnNodes,
  sortDiagnostics,
  type ArtifactProvider,
  type CoreAnalysisResult,
  type DetectedProject,
  type Diagnostic,
  type FrameworkAdapter,
  type RuleDefinition,
  type SourceTextArtifact,
  type Workspace,
} from '../../core/index.js';
import type { AnalysisSession } from '../models/index.js';
import { executeDefinitionsOnArtifacts } from '../execution/definition-executor.js';
import { createAnalysisSession } from './analysis-session.js';
import { createArtifactMaterializer } from './artifact-materializer.js';

export interface KernelAnalysisRequest<TProject = unknown> {
  readonly workspace: Workspace;
  readonly adapter: FrameworkAdapter<TProject>;
  readonly rules: readonly RuleDefinition<unknown, unknown>[];
  readonly fileFilter?: (relativePath: string) => boolean;
  readonly session?: AnalysisSession;
  readonly signal?: AbortSignal;
}

export interface KernelAnalysisOutput {
  readonly result: CoreAnalysisResult;
  readonly detectedProjects: readonly DetectedProject[];
  readonly cacheNamespaces: readonly string[];
  readonly artifactComputeCounts: Readonly<Record<string, number>>;
}

function createWorkspaceSourceTextProvider(
  workspace: Workspace
): ArtifactProvider<SourceTextArtifact> {
  return {
    provides: SOURCE_TEXT_CAPABILITY,
    scope: 'file',
    dependsOn: [],
    async compute(ctx): Promise<SourceTextArtifact> {
      const filePath = ctx.filePath ?? '';
      const content = (await workspace.readFile(filePath)) ?? '';
      return {
        filePath,
        content,
        locator: new Locator(content),
      };
    },
  };
}

function belongsToProject(filePath: string, project: DetectedProject): boolean {
  const scopeRoot = project.sourceRoot ?? project.root;
  if (!scopeRoot) return true;
  return filePath === scopeRoot || filePath.startsWith(`${scopeRoot}/`);
}

function mergeCounts(
  target: Record<string, number>,
  source: Readonly<Record<string, number>>
): void {
  for (const [key, count] of Object.entries(source)) {
    target[key] = (target[key] ?? 0) + count;
  }
}

function assertSingleRuleCapabilities(
  rule: RuleDefinition<unknown, unknown>,
  registry: ReturnType<typeof createCapabilityRegistry>
): void {
  for (const req of rule.requirements.capabilities) {
    if (!req.optional) registry.assertRegistered(req.token);
  }
}

function assertRuleCapabilitiesRegistered(
  rules: readonly RuleDefinition<unknown, unknown>[],
  registry: ReturnType<typeof createCapabilityRegistry>
): void {
  for (const rule of rules) assertSingleRuleCapabilities(rule, registry);
}

async function runRuleOnProjectFile(params: {
  readonly rule: RuleDefinition<unknown, unknown>;
  readonly filePath: string;
  readonly registry: ReturnType<typeof createCapabilityRegistry>;
  readonly materializer: ReturnType<typeof createArtifactMaterializer>;
}): Promise<readonly Diagnostic[]> {
  const { rule, filePath, registry, materializer } = params;
  const tokens = rule.requirements.capabilities
    .filter((req) => !req.optional || registry.has(req.token.id))
    .map((req) => req.token);
  const artifacts = await materializer.materializeForFile(tokens, filePath);

  if (rule.requirements.streamTypes && rule.requirements.streamTypes.length > 0) {
    return executeDefinitionsOnArtifacts([rule], { filePath, artifacts }).diagnostics;
  }
  return runRuleDefinitionOnNodes(rule, { filePath, artifacts, nodes: [] });
}

async function runRulesOnProjectFiles(params: {
  readonly projectFiles: readonly string[];
  readonly rules: readonly RuleDefinition<unknown, unknown>[];
  readonly session: AnalysisSession;
  readonly registry: ReturnType<typeof createCapabilityRegistry>;
  readonly materializer: ReturnType<typeof createArtifactMaterializer>;
}): Promise<Diagnostic[]> {
  const diagnostics: Diagnostic[] = [];
  for (const filePath of params.projectFiles) {
    params.session.throwIfAborted();
    for (const rule of params.rules) {
      diagnostics.push(
        ...(await runRuleOnProjectFile({
          rule,
          filePath,
          registry: params.registry,
          materializer: params.materializer,
        }))
      );
    }
  }
  return diagnostics;
}

interface ProjectAnalysisOutcome {
  readonly cacheNamespace: string;
  readonly diagnostics: Diagnostic[];
  readonly files: readonly string[];
  readonly computeCounts: Readonly<Record<string, number>>;
}

async function analyzeDetectedProject<TProject>(params: {
  readonly project: DetectedProject;
  readonly request: KernelAnalysisRequest<TProject>;
  readonly session: AnalysisSession;
  readonly registry: ReturnType<typeof createCapabilityRegistry>;
  readonly sourceProvider: ArtifactProvider<SourceTextArtifact>;
}): Promise<ProjectAnalysisOutcome> {
  const { project, request, session, registry, sourceProvider } = params;
  const { workspace, adapter, rules } = request;
  session.throwIfAborted();

  const cacheNamespace = `${project.adapterId}:${project.projectId}:${project.configHash}`;
  const loadedProject = await adapter.loadProject(workspace, project);
  const materializer = createArtifactMaterializer({
    workspaceRoot: workspace.root,
    projectId: project.projectId,
    cacheNamespace,
    providers: [
      sourceProvider,
      createTypeScriptAstProvider(),
      createStyleAstProvider(),
      ...adapter.createArtifactProviders(loadedProject),
    ],
    session,
  });

  const projectFiles = workspace.files.filter(
    (file) => belongsToProject(file, project) && (request.fileFilter ? request.fileFilter(file) : true)
  );
  const diagnostics = await runRulesOnProjectFiles({
    projectFiles, rules, session, registry, materializer,
  });
  return { cacheNamespace, diagnostics, files: projectFiles, computeCounts: materializer.getComputeCounts() };
}

async function analyzeDetectedProjects<TProject>(params: {
  readonly projects: readonly DetectedProject[];
  readonly request: KernelAnalysisRequest<TProject>;
  readonly session: AnalysisSession;
  readonly registry: ReturnType<typeof createCapabilityRegistry>;
}): Promise<{
  readonly diagnostics: Diagnostic[];
  readonly cacheNamespaces: string[];
  readonly computeCounts: Record<string, number>;
  readonly analyzedFiles: Set<string>;
}> {
  const diagnostics: Diagnostic[] = [];
  const cacheNamespaces: string[] = [];
  const computeCounts: Record<string, number> = {};
  const analyzedFiles = new Set<string>();
  const sourceProvider = createWorkspaceSourceTextProvider(params.request.workspace);

  for (const project of params.projects) {
    const outcome = await analyzeDetectedProject({
      project,
      request: params.request,
      session: params.session,
      registry: params.registry,
      sourceProvider,
    });
    cacheNamespaces.push(outcome.cacheNamespace);
    diagnostics.push(...outcome.diagnostics);
    for (const file of outcome.files) analyzedFiles.add(file);
    mergeCounts(computeCounts, outcome.computeCounts);
  }
  return { diagnostics, cacheNamespaces, computeCounts, analyzedFiles };
}

function buildKernelOutput(params: {
  readonly diagnostics: readonly Diagnostic[];
  readonly totalFiles: number;
  readonly durationMs: number;
  readonly frameworkId: string;
  readonly detectedProjects: readonly DetectedProject[];
  readonly cacheNamespaces: readonly string[];
  readonly artifactComputeCounts: Readonly<Record<string, number>>;
}): KernelAnalysisOutput {
  const sorted = sortDiagnostics(params.diagnostics);
  return {
    result: {
      diagnostics: sorted,
      parseErrors: [],
      stats: {
        totalFiles: params.totalFiles,
        totalDiagnostics: sorted.length,
        totalErrors: sorted.filter((d) => d.severity === 'error').length,
        totalWarnings: sorted.filter((d) => d.severity === 'warn').length,
        totalInfo: sorted.filter((d) => d.severity === 'info').length,
        durationMs: Math.round(params.durationMs * 100) / 100,
      },
      frameworkId: params.frameworkId,
    },
    detectedProjects: params.detectedProjects,
    cacheNamespaces: params.cacheNamespaces,
    artifactComputeCounts: params.artifactComputeCounts,
  };
}

const EMPTY_AGGREGATION = () => ({
  diagnostics: [] as Diagnostic[],
  cacheNamespaces: [] as string[],
  computeCounts: {} as Record<string, number>,
  analyzedFiles: new Set<string>(),
});

/**
 * Runs a complete framework-neutral analysis pass using only core contracts
 * and the supplied FrameworkAdapter + RuleDefinitions.
 */
export async function runKernelAnalysis<TProject = unknown>(
  request: KernelAnalysisRequest<TProject>
): Promise<KernelAnalysisOutput> {
  const start = performance.now();
  const { workspace, adapter, rules } = request;
  const ownsSession = !request.session;
  const session =
    request.session ?? createAnalysisSession({ signal: request.signal });

  try {
    session.throwIfAborted();
    const registry = createCapabilityRegistry([
      ...CORE_CAPABILITIES,
      ...adapter.capabilities,
    ]);
    assertRuleCapabilitiesRegistered(rules, registry);

    const detection = await adapter.detect(workspace);
    const aggregated = detection.detected
      ? await analyzeDetectedProjects({ projects: detection.projects, request, session, registry })
      : EMPTY_AGGREGATION();

    return buildKernelOutput({
      diagnostics: aggregated.diagnostics,
      totalFiles: aggregated.analyzedFiles.size,
      durationMs: performance.now() - start,
      frameworkId: adapter.id,
      detectedProjects: detection.projects,
      cacheNamespaces: aggregated.cacheNamespaces,
      artifactComputeCounts: aggregated.computeCounts,
    });
  } finally {
    if (ownsSession) session.dispose();
  }
}
