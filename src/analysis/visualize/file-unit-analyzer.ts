import type { Program } from 'oxc-parser';
import { Locator } from '../../core/index.js';
import { computeFileCallGraph } from '../callgraph/call-graph-analyzer.js';
import { isNode } from '../execution/ast-functions.js';
import {
  type FileUnitGraph,
  type UnitBox,
  type UnitEdge,
  type UnitLane,
  TS_LANE_ID,
  boxId,
} from './unit-graph.js';
import { ownerOfLine, readEntryClass } from './ts-members.js';
import {
  buildDependencyLanes,
  buildSpecLane,
  buildStyleLanes,
  buildTemplateLane,
} from './unit-lane-builders.js';
import type {
  CallGraphNode,
  FileUnitInput,
  InjectedDependency,
  MemberSpan,
} from '../models/index.js';

function memberBoxes(members: readonly MemberSpan[]): UnitBox[] {
  const boxes: UnitBox[] = [];
  for (const member of members) {
    boxes.push({
      id: boxId(TS_LANE_ID, member.name, member.line),
      name: member.name,
      kind: member.kind,
      line: member.line,
      column: member.column,
    });
  }
  return boxes;
}

function indexByName(
  members: readonly MemberSpan[]
): ReadonlyMap<string, MemberSpan> {
  const index = new Map<string, MemberSpan>();
  for (const member of members) {
    if (!index.has(member.name)) index.set(member.name, member);
  }
  return index;
}

function indexOwnersByCallNode(
  nodes: readonly CallGraphNode[],
  members: readonly MemberSpan[]
): Map<string, MemberSpan> {
  const ownerById = new Map<string, MemberSpan>();
  for (const node of nodes) {
    const owner = ownerOfLine(members, node.line);
    if (owner) ownerById.set(node.id, owner);
  }
  return ownerById;
}

function recordMemberCallEdge(
  tally: Map<string, UnitEdge>,
  from: MemberSpan,
  to: MemberSpan
): void {
  const fromId = boxId(TS_LANE_ID, from.name, from.line);
  const toId = boxId(TS_LANE_ID, to.name, to.line);
  const key = `${fromId}->${toId}`;
  const existing = tally.get(key);
  tally.set(key, {
    from: fromId,
    to: toId,
    kind: 'member-call',
    direction: 'calls',
    weight: (existing?.weight ?? 0) + 1,
  });
}

function collectMemberCallEdges(
  program: Program,
  locator: Locator,
  members: readonly MemberSpan[]
): UnitEdge[] {
  const graph = computeFileCallGraph(program, locator);
  const ownerById = indexOwnersByCallNode(graph.nodes, members);
  const tally = new Map<string, UnitEdge>();

  for (const edge of graph.edges) {
    if (edge.from === null) continue;
    const from = ownerById.get(edge.from);
    const to = ownerById.get(edge.to);
    if (!from || !to || from === to) continue;
    recordMemberCallEdge(tally, from, to);
  }

  return Array.from(tally.values());
}

function buildTsLane(
  input: FileUnitInput,
  members: readonly MemberSpan[]
): UnitLane {
  return {
    id: TS_LANE_ID,
    kind: 'ts',
    status: 'parsed',
    label: input.entryLabel,
    filePath: input.entryFile,
    boxes: memberBoxes(members),
  };
}

function mapInjectedByProperty(
  injected: readonly InjectedDependency[]
): Map<string, string> {
  const byProperty = new Map<string, string>();
  for (const dependency of injected) {
    byProperty.set(dependency.propertyName, dependency.typeName);
  }
  return byProperty;
}

export function analyzeFileUnitGraph(input: FileUnitInput): FileUnitGraph {
  const program = input.program;
  if (!isNode(program)) {
    return { entryFile: input.entryFile, className: null, lanes: [], edges: [] };
  }

  const { className, members, injected } = readEntryClass(program, input.locator);
  const byName = indexByName(members);
  const edges = collectMemberCallEdges(program, input.locator, members);
  const lanes: UnitLane[] = [buildTsLane(input, members)];

  if (input.template) {
    lanes.push(buildTemplateLane(input.template, byName, edges));
  }
  lanes.push(...buildStyleLanes(input.styles));
  if (input.spec) {
    lanes.push(buildSpecLane({ spec: input.spec, className, byName, edges }));
  }

  lanes.push(
    ...buildDependencyLanes({
      program,
      members,
      injected: mapInjectedByProperty(injected),
      edges,
    })
  );

  return { entryFile: input.entryFile, className, lanes, edges };
}
