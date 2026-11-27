/**
 * @fileoverview AngularProject model and pure Workspace-based project loader.
 */
import type { DetectedProject, Workspace } from '../../../core/index.js';

const STYLE_EXTENSIONS = ['.css', '.scss', '.sass', '.less'] as const;

export interface AngularProject {
  readonly projectId: string;
  readonly workspaceRoot: string;
  readonly root: string;
  readonly sourceRoot: string;
  readonly version?: string;
  readonly configHash: string;
  readonly tsConfigPath?: string;
  readonly tsFiles: readonly string[];
  readonly htmlFiles: readonly string[];
  readonly styleFiles: readonly string[];
  readonly tags: readonly string[];
}

function belongsToRoot(filePath: string, root: string): boolean {
  if (!root) return true;
  return filePath === root || filePath.startsWith(`${root}/`);
}

function isStyleFile(filePath: string): boolean {
  return STYLE_EXTENSIONS.some((ext) => filePath.endsWith(ext));
}

async function resolveTsConfigPath(
  workspace: Workspace,
  root: string
): Promise<string | undefined> {
  const candidates = root
    ? [`${root}/tsconfig.app.json`, `${root}/tsconfig.json`, 'tsconfig.json']
    : ['tsconfig.app.json', 'tsconfig.json'];

  for (const candidate of candidates) {
    if (await workspace.exists(candidate)) return candidate;
  }
  return undefined;
}

/**
 * Loads an AngularProject slice from a Workspace and DetectedProject metadata.
 */
export async function loadAngularProject(
  workspace: Workspace,
  detected: DetectedProject
): Promise<AngularProject> {
  const filterRoot = detected.sourceRoot ?? detected.root;
  const scopedFiles = workspace.files
    .filter((file) => belongsToRoot(file, filterRoot))
    .sort();

  const tsFiles = scopedFiles.filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.d.ts')
  );
  const htmlFiles = scopedFiles.filter((file) => file.endsWith('.html'));
  const styleFiles = scopedFiles.filter(isStyleFile);
  const tsConfigPath = await resolveTsConfigPath(workspace, detected.root);

  return {
    projectId: detected.projectId,
    workspaceRoot: workspace.root,
    root: detected.root,
    sourceRoot: detected.sourceRoot ?? (detected.root ? `${detected.root}/src` : 'src'),
    ...(detected.version ? { version: detected.version } : {}),
    configHash: detected.configHash,
    ...(tsConfigPath ? { tsConfigPath } : {}),
    tsFiles,
    htmlFiles,
    styleFiles,
    tags: detected.tags ?? [],
  };
}
