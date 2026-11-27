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
      const visited = new Set<string>();
      const queue = [...(directDeps.get(artifactKey) ?? [])];

      while (queue.length > 0) {
        const current = queue.shift()!;
        if (current === artifactKey || visited.has(current)) continue;
        visited.add(current);
        const upstream = directDeps.get(current);
        if (upstream) {
          for (const dep of upstream) {
            if (!visited.has(dep) && dep !== artifactKey) {
              queue.push(dep);
            }
          }
        }
      }

      return Object.freeze(Array.from(visited).sort());
    },

    clear(): void {
      directDeps.clear();
    },
  };
}
