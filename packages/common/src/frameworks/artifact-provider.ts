/**
 * @fileoverview Core ArtifactProvider contract keyed by typed CapabilityToken<T>.
 *
 * Adapters and language modules supply ArtifactProviders rather than forcing
 * a universal/lossy AST representation into the kernel.
 */
import type {
  CapabilityRequirement,
  CapabilityToken,
} from '../capabilities/capability-token.js';
import type { CapabilityReader } from '../rules/rule-definition.js';

export type ArtifactScope = 'file' | 'project' | 'workspace';

export interface ArtifactComputeContext {
  readonly workspaceRoot: string;
  readonly projectId?: string;
  readonly filePath?: string;
  readonly dependencies: CapabilityReader;
}

export interface ArtifactProvider<T = unknown> {
  /** Typed capability token identifying the produced artifact and its schema version. */
  readonly provides: CapabilityToken<T>;
  /** Granularity at which this artifact is cached and invalidated. */
  readonly scope: ArtifactScope;
  /** Upstream capabilities required before computing this artifact. */
  readonly dependsOn: readonly CapabilityRequirement<unknown>[];
  /** Optional provider version or cache salt when implementation changes without schema change. */
  readonly cacheVersion?: string;
  /** Computes the artifact value on demand; invoked at most once per scope key per run. */
  compute(context: ArtifactComputeContext): Promise<T> | T;
}
