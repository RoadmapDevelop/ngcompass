import { Locator } from '../../core/index.js';
import { isNode } from '../execution/ast-functions.js';
import { collectDependencyRefs } from './dependency-refs.js';
import { analyzeSpec } from './spec-refs.js';
import { collectStyleSelectors } from './style-selectors.js';
import { collectTemplateRefs } from './template-refs.js';
import {
  type UnitBox,
  type UnitEdge,
  type UnitLane,
  SPEC_LANE_ID,
  TEMPLATE_LANE_ID,
  TS_LANE_ID,
  boxId,
  dependencyLaneId,
  stylesLaneId,
} from './unit-graph.js';
import type {
  AstNodeLike,
  DependencyRef,
  MemberSpan,
  SpecInput,
  SpecRef,
  SpecTest,
  StyleInput,
  TemplateInput,
  TemplateRef,
} from '../models/index.js';

interface TemplateLaneContext {
  readonly byName: ReadonlyMap<string, MemberSpan>;
  readonly boxes: Map<string, UnitBox>;
  readonly edges: UnitEdge[];
}

function appendTemplateRef(ref: TemplateRef, ctx: TemplateLaneContext): void {
  const member = ctx.byName.get(ref.memberName);
  if (!member) return;

  const existing = ctx.boxes.get(ref.memberName);
  const line = existing ? Math.min(existing.line, ref.line) : ref.line;
  const id = boxId(TEMPLATE_LANE_ID, ref.memberName, 0);
  ctx.boxes.set(ref.memberName, {
    id,
    name: ref.memberName,
    kind: 'binding',
    line,
    column: ref.column,
  });

  const memberBoxId = boxId(TS_LANE_ID, member.name, member.line);
  const isEvent = ref.direction === 'control-up';
  ctx.edges.push({
    from: isEvent ? id : memberBoxId,
    to: isEvent ? memberBoxId : id,
    kind: isEvent ? 'template-event' : 'template-binding',
    direction: ref.direction,
    weight: ref.weight,
  });
}

export function buildTemplateLane(
  template: TemplateInput,
  byName: ReadonlyMap<string, MemberSpan>,
  edges: UnitEdge[]
): UnitLane {
  const base = {
    id: TEMPLATE_LANE_ID,
    kind: 'template',
    status: template.status,
    label: template.label,
    filePath: template.filePath,
  } as const;

  if (!template.analysis || !template.locator) {
    return { ...base, boxes: [] };
  }

  const refs = collectTemplateRefs(
    template.analysis,
    new Set(byName.keys()),
    template.locator
  );
  const boxes = new Map<string, UnitBox>();
  for (const ref of refs) {
    appendTemplateRef(ref, { byName, boxes, edges });
  }

  return { ...base, boxes: Array.from(boxes.values()) };
}

function buildStyleBoxes(laneId: string, content: string | null): UnitBox[] {
  if (content === null) return [];
  const locator = new Locator(content);
  return collectStyleSelectors(content, locator).map((selector) => ({
    id: boxId(laneId, selector.name, selector.line),
    name: selector.name,
    kind: 'selector',
    line: selector.line,
    column: selector.column,
  }));
}

export function buildStyleLanes(styles: readonly StyleInput[]): UnitLane[] {
  return styles.map((style, index) => {
    const laneId = stylesLaneId(index);
    return {
      id: laneId,
      kind: 'styles',
      status: style.status,
      label: style.label,
      filePath: style.filePath,
      boxes: buildStyleBoxes(laneId, style.content),
    };
  });
}

export interface SpecLaneInput {
  readonly spec: SpecInput;
  readonly className: string | null;
  readonly byName: ReadonlyMap<string, MemberSpan>;
  readonly edges: UnitEdge[];
}

function buildSpecTestBoxes(tests: readonly SpecTest[]): UnitBox[] {
  return tests.map((test) => ({
    id: boxId(SPEC_LANE_ID, test.title, test.line),
    name: test.title,
    kind: 'test',
    line: test.line,
    column: test.column,
  }));
}

function appendSpecUsageEdges(
  refs: readonly SpecRef[],
  byName: ReadonlyMap<string, MemberSpan>,
  edges: UnitEdge[]
): void {
  for (const ref of refs) {
    const member = byName.get(ref.memberName);
    if (!member) continue;
    edges.push({
      from: boxId(SPEC_LANE_ID, ref.testTitle, ref.testLine),
      to: boxId(TS_LANE_ID, member.name, member.line),
      kind: 'spec-usage',
      direction: 'calls',
      weight: ref.weight,
    });
  }
}

export function buildSpecLane(input: SpecLaneInput): UnitLane {
  const { spec, className, byName, edges } = input;
  const base = {
    id: SPEC_LANE_ID,
    kind: 'spec',
    status: spec.status,
    label: spec.label,
    filePath: spec.filePath,
  } as const;

  if (!spec.program || !spec.locator || !isNode(spec.program)) {
    return { ...base, boxes: [] };
  }

  const analysis = analyzeSpec({
    program: spec.program,
    locator: spec.locator,
    className,
    memberNames: new Set(byName.keys()),
  });

  appendSpecUsageEdges(analysis.refs, byName, edges);
  return { ...base, boxes: buildSpecTestBoxes(analysis.tests) };
}

export interface DependencyLanesInput {
  readonly program: AstNodeLike;
  readonly members: readonly MemberSpan[];
  readonly injected: ReadonlyMap<string, string>;
  readonly edges: UnitEdge[];
}

function populateDependencyBoxes(
  refs: readonly DependencyRef[],
  byType: ReadonlyMap<string, Map<string, UnitBox>>,
  edges: UnitEdge[]
): void {
  for (const ref of refs) {
    const boxes = byType.get(ref.typeName);
    if (!boxes) continue;

    const id = boxId(dependencyLaneId(ref.typeName), ref.memberName, 0);
    boxes.set(ref.memberName, {
      id,
      name: ref.memberName,
      kind: 'member',
      line: 0,
      column: 0,
    });

    edges.push({
      from: boxId(TS_LANE_ID, ref.ownerName, ref.ownerLine),
      to: id,
      kind: 'dependency-usage',
      direction: 'calls',
      weight: ref.weight,
    });
  }
}

function toDependencyLanes(
  byType: ReadonlyMap<string, Map<string, UnitBox>>
): UnitLane[] {
  const lanes: UnitLane[] = [];
  for (const [typeName, boxes] of byType) {
    lanes.push({
      id: dependencyLaneId(typeName),
      kind: 'dependency',
      status: 'parsed',
      label: typeName,
      filePath: null,
      boxes: Array.from(boxes.values()),
    });
  }
  return lanes;
}

export function buildDependencyLanes(input: DependencyLanesInput): UnitLane[] {
  const refs = collectDependencyRefs(input.program, input.members, input.injected);
  const byType = new Map<string, Map<string, UnitBox>>();

  for (const typeName of input.injected.values()) {
    if (!byType.has(typeName)) byType.set(typeName, new Map());
  }

  populateDependencyBoxes(refs, byType, input.edges);
  return toDependencyLanes(byType);
}
