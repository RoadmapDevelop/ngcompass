import {
  MEMBER_TYPES,
  isNode,
  keyName,
  spanOffset,
  walkWithParent,
} from '../execution/ast-functions.js';
import { ownerOfOffset } from './ts-members.js';
import type {
  AstNodeLike,
  DependencyRef,
  MemberSpan,
} from '../models/index.js';

interface DependencyAccumulator {
  readonly typeName: string;
  readonly memberName: string;
  readonly ownerName: string;
  readonly ownerLine: number;
  weight: number;
}

function injectedPropertyName(
  object: unknown,
  byProperty: ReadonlyMap<string, string>
): string | undefined {
  if (!isNode(object) || !MEMBER_TYPES.has(object.type)) return undefined;
  if (!isNode(object.object) || object.object.type !== 'ThisExpression') {
    return undefined;
  }
  const propertyName = keyName(object.property);
  return byProperty.has(propertyName) ? propertyName : undefined;
}

interface DependencyRefContext {
  readonly members: readonly MemberSpan[];
  readonly byProperty: ReadonlyMap<string, string>;
  readonly tally: Map<string, DependencyAccumulator>;
}

function recordDependencyRef(
  node: AstNodeLike,
  ctx: DependencyRefContext
): void {
  if (!MEMBER_TYPES.has(node.type) || node.computed === true) return;

  const propertyName = injectedPropertyName(node.object, ctx.byProperty);
  if (!propertyName) return;

  const typeName = ctx.byProperty.get(propertyName);
  if (!typeName) return;

  const owner = ownerOfOffset(ctx.members, spanOffset(node, 'start'));
  if (!owner) return;

  const memberName = keyName(node.property);
  const key = `${typeName}.${memberName}|${owner.name}@${owner.line}`;
  const existing = ctx.tally.get(key);
  if (existing) {
    existing.weight++;
    return;
  }
  ctx.tally.set(key, {
    typeName,
    memberName,
    ownerName: owner.name,
    ownerLine: owner.line,
    weight: 1,
  });
}

export function collectDependencyRefs(
  program: AstNodeLike,
  members: readonly MemberSpan[],
  byProperty: ReadonlyMap<string, string>
): readonly DependencyRef[] {
  if (byProperty.size === 0) return [];

  const tally = new Map<string, DependencyAccumulator>();
  const ctx: DependencyRefContext = { members, byProperty, tally };
  walkWithParent(program, undefined, (node) => recordDependencyRef(node, ctx));
  return Array.from(tally.values());
}
