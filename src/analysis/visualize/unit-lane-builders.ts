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
  MemberSpan,
  SpecInput,
  StyleInput,
  TemplateInput,
} from '../models/index.js';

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
    const member = byName.get(ref.memberName);
    if (!member) continue;

    const existing = boxes.get(ref.memberName);
    const line = existing ? Math.min(existing.line, ref.line) : ref.line;
    const id = boxId(TEMPLATE_LANE_ID, ref.memberName, 0);
    boxes.set(ref.memberName, {
      id,
      name: ref.memberName,
      kind: 'binding',
      line,
      column: ref.column,
    });

    const memberBoxIdentifier = boxId(TS_LANE_ID, member.name, member.line);
    const isEvent = ref.direction === 'control-up';
    edges.push({
      from: isEvent ? id : memberBoxIdentifier,
      to: isEvent ? memberBoxIdentifier : id,
      kind: isEvent ? 'template-event' : 'template-binding',
      direction: ref.direction,
      weight: ref.weight,
    });
  }

  return { ...base, boxes: Array.from(boxes.values()) };
}

export function buildStyleLanes(styles: readonly StyleInput[]): UnitLane[] {
  const lanes: UnitLane[] = [];

  for (let i = 0; i < styles.length; i++) {
    const style = styles[i];
    const laneId = stylesLaneId(i);
    const boxes: UnitBox[] = [];

    if (style.content !== null) {
      const locator = new Locator(style.content);
      for (const selector of collectStyleSelectors(style.content, locator)) {
        boxes.push({
          id: boxId(laneId, selector.name, selector.line),
          name: selector.name,
          kind: 'selector',
          line: selector.line,
          column: selector.column,
        });
      }
    }

    lanes.push({
      id: laneId,
      kind: 'styles',
      status: style.status,
      label: style.label,
      filePath: style.filePath,
      boxes,
    });
  }

  return lanes;
}

export function buildSpecLane(
  spec: SpecInput,
  className: string | null,
  byName: ReadonlyMap<string, MemberSpan>,
  edges: UnitEdge[]
): UnitLane {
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

  const analysis = analyzeSpec(
    spec.program,
    spec.locator,
    className,
    new Set(byName.keys())
  );

  const boxes: UnitBox[] = [];
  for (const test of analysis.tests) {
    boxes.push({
      id: boxId(SPEC_LANE_ID, test.title, test.line),
      name: test.title,
      kind: 'test',
      line: test.line,
      column: test.column,
    });
  }

  for (const ref of analysis.refs) {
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

  return { ...base, boxes };
}

export function buildDependencyLanes(
  program: AstNodeLike,
  members: readonly MemberSpan[],
  injected: ReadonlyMap<string, string>,
  edges: UnitEdge[]
): UnitLane[] {
  const refs = collectDependencyRefs(program, members, injected);
  const byType = new Map<string, Map<string, UnitBox>>();

  for (const typeName of injected.values()) {
    if (!byType.has(typeName)) byType.set(typeName, new Map());
  }

  for (const ref of refs) {
    const laneId = dependencyLaneId(ref.typeName);
    const boxes = byType.get(ref.typeName);
    if (!boxes) continue;

    const id = boxId(laneId, ref.memberName, 0);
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
