/**
 * @fileoverview Explicit artifact dependency graph tracker (ARC-22).
 *
 * Records direct upstream artifact keys for every materialized artifact and
 * computes deterministic transitive dependency closures without cycles.
 */

export interface ArtifactDependencyTracker {
  record(artifactKey: string, dependencies: readonly string[]): void;
  getDirect(artifactKey: string): readonly string[];
  getTransitive(artifactKey: string): readonly string[];
  clear(): void;
}

interface TransitiveWalkState {
  readonly rootKey: string;
  readonly visited: Set<string>;
  readonly queue: string[];
}

function enqueueUnvisited(
  state: TransitiveWalkState,
  upstream: readonly string[] | undefined
): void {
  if (!upstream) return;
  for (const dep of upstream) {
    if (dep !== state.rootKey && !state.visited.has(dep)) {
      state.queue.push(dep);
    }
  }
}

function collectTransitiveDependencies(
  directDeps: ReadonlyMap<string, readonly string[]>,
  artifactKey: string
): readonly string[] {
  const state: TransitiveWalkState = {
    rootKey: artifactKey,
    visited: new Set<string>(),
    queue: [...(directDeps.get(artifactKey) ?? [])],
  };

  while (state.queue.length > 0) {
    const current = state.queue.shift()!;
    if (current === artifactKey || state.visited.has(current)) continue;
    state.visited.add(current);
    enqueueUnvisited(state, directDeps.get(current));
  }

  return Object.freeze(Array.from(state.visited).sort());
}

export function createArtifactDependencyTracker(): ArtifactDependencyTracker {
  const directDeps = new Map<string, readonly string[]>();

  return {
    record(artifactKey: string, dependencies: readonly string[]): void {
      directDeps.set(artifactKey, Object.freeze([...new Set(dependencies)]));
    },

    getDirect(artifactKey: string): readonly string[] {
      return directDeps.get(artifactKey) ?? [];
    },

    getTransitive(artifactKey: string): readonly string[] {
      return collectTransitiveDependencies(directDeps, artifactKey);
    },

    clear(): void {
      directDeps.clear();
    },
  };
}
