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

    for (const rule of rules) {
      for (const req of rule.requirements.capabilities) {
        if (!req.optional) {
          registry.assertRegistered(req.token);
        }
      }
    }

    const detection = await adapter.detect(workspace);
    const allDiagnostics: Diagnostic[] = [];
    const cacheNamespaces: string[] = [];
    const totalComputeCounts: Record<string, number> = {};
    const analyzedFiles = new Set<string>();

    if (detection.detected) {
      const sourceProvider = createWorkspaceSourceTextProvider(workspace);

      for (const project of detection.projects) {
        session.throwIfAborted();
        const cacheNamespace = `${project.adapterId}:${project.projectId}:${project.configHash}`;
        cacheNamespaces.push(cacheNamespace);

        const loadedProject = await adapter.loadProject(workspace, project);
        const adapterProviders = adapter.createArtifactProviders(loadedProject);
        const materializer = createArtifactMaterializer({
          workspaceRoot: workspace.root,
          projectId: project.projectId,
          cacheNamespace,
          providers: [
            sourceProvider,
            createTypeScriptAstProvider(),
            createStyleAstProvider(),
            ...adapterProviders,
          ],
          session,
        });

        const projectFiles = workspace.files.filter(
          (file) =>
            belongsToProject(file, project) &&
            (request.fileFilter ? request.fileFilter(file) : true)
        );

        for (const filePath of projectFiles) {
          session.throwIfAborted();
          analyzedFiles.add(filePath);
          for (const rule of rules) {
            const tokens = rule.requirements.capabilities
              .filter((req) => !req.optional || registry.has(req.token.id))
              .map((req) => req.token);
            const artifacts = await materializer.materializeForFile(
              tokens,
              filePath
            );
            const emitted =
              rule.requirements.streamTypes &&
              rule.requirements.streamTypes.length > 0
                ? executeDefinitionsOnArtifacts([rule], filePath, artifacts)
                    .diagnostics
                : runRuleDefinitionOnNodes(rule, {
                    filePath,
                    artifacts,
                    nodes: [],
                  });
            allDiagnostics.push(...emitted);
          }
        }

        mergeCounts(totalComputeCounts, materializer.getComputeCounts());
      }
    }

    const sorted = sortDiagnostics(allDiagnostics);
    const totalErrors = sorted.filter((d) => d.severity === 'error').length;
    const totalWarnings = sorted.filter((d) => d.severity === 'warn').length;
    const totalInfo = sorted.filter((d) => d.severity === 'info').length;

    return {
      result: {
        diagnostics: sorted,
        parseErrors: [],
        stats: {
          totalFiles: analyzedFiles.size,
          totalDiagnostics: sorted.length,
          totalErrors,
          totalWarnings,
          totalInfo,
          durationMs: Math.round((performance.now() - start) * 100) / 100,
        },
        frameworkId: adapter.id,
      },
      detectedProjects: detection.projects,
      cacheNamespaces,
      artifactComputeCounts: totalComputeCounts,
    };
  } finally {
    if (ownsSession) {
      session.dispose();
    }
  }
}
