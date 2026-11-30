interface Frame {
  readonly node: string;
  readonly iterator: Iterator<string>;
}

interface CycleSearchState {
  readonly graph: ReadonlyMap<string, ReadonlySet<string>>;
  readonly cycles: string[][];
  readonly visited: Set<string>;
  readonly onStackDepth: Map<string, number>;
  readonly path: string[];
  readonly seenCycles: Set<string>;
  readonly stack: Frame[];
}

export function findCircularDependencies(
  graph: ReadonlyMap<string, ReadonlySet<string>>
): string[][] {
  const state: CycleSearchState = {
    graph,
    cycles: [],
    visited: new Set<string>(),
    onStackDepth: new Map<string, number>(),
    path: [],
    seenCycles: new Set<string>(),
    stack: [],
  };

  for (const root of graph.keys()) {
    if (state.visited.has(root)) continue;
    pushFrame(root, state);

    while (state.stack.length > 0) {
      stepTraversal(state);
    }
  }

  return state.cycles;
}

function stepTraversal(state: CycleSearchState): void {
  const top = state.stack[state.stack.length - 1];
  const next = top.iterator.next();

  if (next.done) {
    state.onStackDepth.delete(top.node);
    state.path.pop();
    state.stack.pop();
    return;
  }

  const neighbor = next.value;
  const depthInPath = state.onStackDepth.get(neighbor);
  if (depthInPath !== undefined) {
    recordCycle(neighbor, depthInPath, state);
    return;
  }

  if (!state.visited.has(neighbor)) {
    pushFrame(neighbor, state);
  }
}

function recordCycle(
  neighbor: string,
  depthInPath: number,
  state: CycleSearchState
): void {
  const cycle = state.path.slice(depthInPath);
  const key = canonicalKey(cycle);
  if (state.seenCycles.has(key)) return;
  state.seenCycles.add(key);
  cycle.push(neighbor);
  state.cycles.push(cycle);
}

function pushFrame(node: string, state: CycleSearchState): void {
  state.visited.add(node);
  state.onStackDepth.set(node, state.path.length);
  state.path.push(node);
  const neighbors = state.graph.get(node);
  state.stack.push({
    node,
    iterator: neighbors ? neighbors.values() : EMPTY_ITERATOR,
  });
}

const EMPTY_ITERATOR: Iterator<string> = {
  next: () => ({ done: true, value: undefined }),
};

function canonicalKey(cycleNodes: ReadonlyArray<string>): string {
  let minIndex = 0;
  for (let i = 1; i < cycleNodes.length; i++) {
    if (cycleNodes[i] < cycleNodes[minIndex]) {
      minIndex = i;
    }
  }
  const length = cycleNodes.length;
  let key = cycleNodes[minIndex];
  for (let offset = 1; offset < length; offset++) {
    key += '|' + cycleNodes[(minIndex + offset) % length];
  }
  return key;
}
