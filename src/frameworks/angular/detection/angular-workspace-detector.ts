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
    const tags = cfg.projectType ? [cfg.projectType] : [];
    return {
      projectId,
      adapterId: 'angular',
      root,
      sourceRoot,
      ...(angularVersion ? { version: angularVersion } : {}),
      configHash: hashProjectConfig([
        'angular',
        projectId,
        root,
        sourceRoot,
        angularVersion ?? '',
        JSON.stringify(cfg),
      ]),
      tags,
    };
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
      projects.push({
        projectId,
        adapterId: 'angular',
        root,
        sourceRoot,
        ...(angularVersion ? { version: angularVersion } : {}),
        configHash: hashProjectConfig([
          'angular-nx',
          projectId,
          root,
          sourceRoot,
          angularVersion ?? '',
          raw,
        ]),
        tags: cfg.projectType ? [cfg.projectType] : [],
      });
    } catch {
      continue;
    }
  }
  return projects;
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
    return {
      adapterId: 'angular',
      detected: true,
      confidence: 'high',
      projects: fromAngularJson,
    };
  }

  const fromNx = await detectFromNxProjectFiles(workspace, version);
  if (fromNx.length > 0 && version) {
    return {
      adapterId: 'angular',
      detected: true,
      confidence: 'high',
      projects: fromNx,
    };
  }

  if (version) {
    const projectId = packageName ?? 'angular-app';
    return {
      adapterId: 'angular',
      detected: true,
      confidence: 'medium',
      projects: [
        {
          projectId,
          adapterId: 'angular',
          root: '',
          sourceRoot: 'src',
          version,
          configHash: hashProjectConfig(['angular-pkg', projectId, version]),
          tags: ['application'],
        },
      ],
    };
  }

  return {
    adapterId: 'angular',
    detected: false,
    confidence: 'low',
    projects: [],
  };
}
