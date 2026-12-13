/**
 * @fileoverview Pure Workspace-based Angular workspace and multi-project detector.
 *
 * Detects angular.json, Nx project.json, and @angular/core package.json version
 * strictly through the core Workspace interface (zero direct node:fs access).
 */
import { createHash } from 'node:crypto';
import type {
  DetectedProject,
  FrameworkDetection,
  Workspace,
} from '../../../core/index.js';

interface AngularJsonProject {
  readonly projectType?: string;
  readonly root?: string;
  readonly sourceRoot?: string;
}

interface AngularJsonShape {
  readonly projects?: Readonly<Record<string, AngularJsonProject>>;
}

interface PackageJsonShape {
  readonly name?: string;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

function normalizeRelativeRoot(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function cleanVersionRange(raw?: string): string | undefined {
  if (!raw) return undefined;
  const match = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/.exec(raw);
  return match?.[1] ?? raw.trim();
}

function hashProjectConfig(parts: readonly string[]): string {
  return createHash('sha256')
    .update(parts.join('|'))
    .digest('hex')
    .slice(0, 16);
}

async function detectAngularVersion(
  workspace: Workspace
): Promise<{ readonly version?: string; readonly packageName?: string }> {
  const raw = await workspace.readFile('package.json');
  if (!raw) return {};

  try {
    const pkg = JSON.parse(raw) as PackageJsonShape;
    const rawRange =
      pkg.dependencies?.['@angular/core'] ??
      pkg.devDependencies?.['@angular/core'] ??
      pkg.peerDependencies?.['@angular/core'];
    return {
      version: cleanVersionRange(rawRange),
      packageName: pkg.name,
    };
  } catch {
    return {};
  }
}

function buildDetectedProject(params: {
  readonly projectId: string;
  readonly root: string;
  readonly sourceRoot: string;
  readonly angularVersion?: string;
  readonly hashNamespace: 'angular' | 'angular-nx';
  readonly serializedConfig: string;
  readonly projectType?: string;
}): DetectedProject {
  return {
    projectId: params.projectId,
    adapterId: 'angular',
    root: params.root,
    sourceRoot: params.sourceRoot,
    ...(params.angularVersion ? { version: params.angularVersion } : {}),
    configHash: hashProjectConfig([
      params.hashNamespace,
      params.projectId,
      params.root,
      params.sourceRoot,
      params.angularVersion ?? '',
      params.serializedConfig,
    ]),
    tags: params.projectType ? [params.projectType] : [],
  };
}

async function detectFromAngularJson(
  workspace: Workspace,
  angularVersion?: string
): Promise<DetectedProject[] | undefined> {
  const raw = await workspace.readFile('angular.json');
  if (!raw) return undefined;

  let parsed: AngularJsonShape;
  try {
    parsed = JSON.parse(raw) as AngularJsonShape;
  } catch {
    return undefined;
  }

  const entries = Object.entries(parsed.projects ?? {}).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  if (entries.length === 0) return [];

  return entries.map(([projectId, cfg]) => {
    const root = normalizeRelativeRoot(cfg.root);
    const sourceRoot = normalizeRelativeRoot(
      cfg.sourceRoot ?? (root ? `${root}/src` : 'src')
    );
    return buildDetectedProject({
      projectId,
      root,
      sourceRoot,
      angularVersion,
      hashNamespace: 'angular',
      serializedConfig: JSON.stringify(cfg),
      projectType: cfg.projectType,
    });
  });
}

async function detectFromNxProjectFiles(
  workspace: Workspace,
  angularVersion?: string
): Promise<DetectedProject[]> {
  const projectJsonFiles = workspace.files
    .filter((f) => f === 'project.json' || f.endsWith('/project.json'))
    .sort();

  const projects: DetectedProject[] = [];
  for (const file of projectJsonFiles) {
    const raw = await workspace.readFile(file);
    if (!raw) continue;
    try {
      const cfg = JSON.parse(raw) as AngularJsonProject & { name?: string };
      const root = normalizeRelativeRoot(
        file === 'project.json' ? '' : file.slice(0, -'/project.json'.length)
      );
      const projectId = cfg.name ?? (root || 'root');
      const sourceRoot = normalizeRelativeRoot(
        cfg.sourceRoot ?? (root ? `${root}/src` : 'src')
      );
      projects.push(
        buildDetectedProject({
          projectId,
          root,
          sourceRoot,
          angularVersion,
          hashNamespace: 'angular-nx',
          serializedConfig: raw,
          projectType: cfg.projectType,
        })
      );
    } catch {
      continue;
    }
  }
  return projects;
}

function createDetectionResult(
  confidence: FrameworkDetection['confidence'],
  projects: readonly DetectedProject[]
): FrameworkDetection {
  return {
    adapterId: 'angular',
    detected: projects.length > 0,
    confidence,
    projects,
  };
}

function buildFallbackPackageProject(
  packageName: string | undefined,
  version: string
): DetectedProject {
  const projectId = packageName ?? 'angular-app';
  return {
    projectId,
    adapterId: 'angular',
    root: '',
    sourceRoot: 'src',
    version,
    configHash: hashProjectConfig(['angular-pkg', projectId, version]),
    tags: ['application'],
  };
}

/**
 * Detects Angular projects in a single-app or multi-project workspace.
 */
export async function detectAngularWorkspace(
  workspace: Workspace
): Promise<FrameworkDetection> {
  const { version, packageName } = await detectAngularVersion(workspace);
  const fromAngularJson = await detectFromAngularJson(workspace, version);
  if (fromAngularJson && fromAngularJson.length > 0) {
    return createDetectionResult('high', fromAngularJson);
  }

  const fromNx = await detectFromNxProjectFiles(workspace, version);
  if (fromNx.length > 0 && version) {
    return createDetectionResult('high', fromNx);
  }

  if (version) {
    return createDetectionResult('medium', [
      buildFallbackPackageProject(packageName, version),
    ]);
  }

  return createDetectionResult('low', []);
}
