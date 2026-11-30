function addReverseEdge(
  reverse: Map<string, Set<string>>,
  from: string,
  to: string
): void {
  let incoming = reverse.get(to);
  if (!incoming) {
    incoming = new Set<string>();
    reverse.set(to, incoming);
  }
  incoming.add(from);
}

export function buildReverseAdjacency(
  graph: ReadonlyMap<string, ReadonlySet<string>>
): Map<string, Set<string>> {
  const reverse = new Map<string, Set<string>>();
  for (const [from, targets] of graph) {
    for (const to of targets) {
      addReverseEdge(reverse, from, to);
    }
  }
  return reverse;
}

export function collectNeighborhood(
  graph: ReadonlyMap<string, ReadonlySet<string>>,
  focus: string,
  depth: number
): Set<string> {
  const reverse = buildReverseAdjacency(graph);
  const visited = new Set<string>([focus]);
  let frontier: string[] = [focus];

  for (let hop = 0; hop < depth; hop++) {
    const next: string[] = [];
    for (const node of frontier) {
      expandInto(graph.get(node), visited, next);
      expandInto(reverse.get(node), visited, next);
    }
    if (next.length === 0) break;
    frontier = next;
  }

  return visited;
}

function expandInto(
  neighbors: ReadonlySet<string> | undefined,
  visited: Set<string>,
  next: string[]
): void {
  if (!neighbors) return;
  for (const neighbor of neighbors) {
    if (!visited.has(neighbor)) {
      visited.add(neighbor);
      next.push(neighbor);
    }
  }
}

function filterTargetsToNodes(
  targets: ReadonlySet<string> | undefined,
  nodes: ReadonlySet<string>
): Set<string> {
  const kept = new Set<string>();
  if (!targets) return kept;
  for (const target of targets) {
    if (nodes.has(target)) kept.add(target);
  }
  return kept;
}

export function scopeGraphToNodes(
  graph: ReadonlyMap<string, ReadonlySet<string>>,
  nodes: ReadonlySet<string>
): Map<string, Set<string>> {
  const scoped = new Map<string, Set<string>>();
  for (const node of nodes) {
    scoped.set(node, filterTargetsToNodes(graph.get(node), nodes));
  }
  return scoped;
}

export function filterCyclesByNeighborhood(
  cycles: ReadonlyArray<ReadonlyArray<string>>,
  neighborhood: ReadonlySet<string>
): string[][] {
  const result: string[][] = [];
  for (const cycle of cycles) {
    if (cycle.some((node) => neighborhood.has(node))) {
      result.push(cycle.slice());
    }
  }
  return result;
}
