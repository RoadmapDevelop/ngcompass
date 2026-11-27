/**
 * @fileoverview Framework-neutral Workspace, FrameworkDetection, and FrameworkAdapter<TProject> contracts.
 *
 * Supports multi-project workspaces where each detected project carries its own
 * adapterId, root, version, and configHash for cache namespacing. Zero framework-specific
 * imports or conditionals exist in core.
 */
import type { CapabilityToken } from '../capabilities/capability-token.js';
import type { RuleDefinition } from '../rules/rule-definition.js';
import type { ArtifactProvider } from './artifact-provider.js';

/**
 * Pure, I/O-abstracted workspace descriptor passed to FrameworkAdapter.detect() and loadProject().
 */
export interface Workspace {
  /** Absolute normalized root path of the repository or workspace. */
  readonly root: string;
  /** Workspace-relative POSIX paths of discovered files. */
  readonly files: readonly string[];
  /** Reads a UTF-8 file relative to workspace root (provided by composition root / FileSystemPort). */
  readFile(relativePath: string): Promise<string | undefined>;
  /** Checks whether a workspace-relative path exists. */
  exists(relativePath: string): Promise<boolean>;
}

/**
 * Metadata for a single detected project inside a single- or multi-project workspace.
 */
export interface DetectedProject {
  /** Unique project identifier within the workspace (e.g. 'web-app', 'admin-lib'). */
  readonly projectId: string;
  /** Identifier of the FrameworkAdapter that owns this project. */
  readonly adapterId: string;
  /** Workspace-relative POSIX root directory of this project ('' for root project). */
  readonly root: string;
  /** Optional workspace-relative POSIX source root (e.g. 'src'). */
  readonly sourceRoot?: string;
  /** Detected framework version string (e.g. '19.2.0') for rule version gating. */
  readonly version?: string;
  /** Deterministic hash of framework/project config inputs for cache namespacing. */
  readonly configHash: string;
  /** Optional adapter-defined metadata tags (e.g. 'application', 'library', 'standalone'). */
  readonly tags?: readonly string[];
}

export interface FrameworkDetection {
  readonly adapterId: string;
  readonly detected: boolean;
  readonly confidence: 'high' | 'medium' | 'low';
  /** All projects owned by this adapter in the workspace (empty when detected === false). */
  readonly projects: readonly DetectedProject[];
}

/**
 * First-class framework adapter contract.
 * Framework adapters expose typed namespaced capabilities via ArtifactProviders
 * rather than imposing a universal AST on the kernel.
 */
export interface FrameworkAdapter<TProject = unknown> {
  /** Stable lowercase adapter identifier (e.g. 'angular', 'react', 'fake-framework'). */
  readonly id: string;
  /** Human-readable display name. */
  readonly displayName: string;
  /** Namespaced capability tokens declared by this adapter. */
  readonly capabilities: readonly CapabilityToken<unknown>[];
  /** Detects whether this framework is present and enumerates all owned projects. */
  detect(workspace: Workspace): Promise<FrameworkDetection> | FrameworkDetection;
  /** Loads framework-specific project context for a detected project. */
  loadProject(
    workspace: Workspace,
    project: DetectedProject
  ): Promise<TProject> | TProject;
  /** Returns artifact providers scoped to the loaded project. */
  createArtifactProviders(
    project: TProject
  ): readonly ArtifactProvider<unknown>[];
  /** Optional built-in rules contributed directly by this adapter. */
  readonly rules?: readonly RuleDefinition<unknown, unknown>[];
}
