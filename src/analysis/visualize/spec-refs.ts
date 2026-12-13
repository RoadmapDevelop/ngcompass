import { Locator } from '../../core/index.js';
import {
  MEMBER_TYPES,
  isNode,
  keyName,
  spanOffset,
  walkWithParent,
} from '../execution/ast-functions.js';
import { typeReferenceName } from './ts-members.js';
import type {
  AstNodeLike,
  SpecAnalysis,
  SpecTest,
} from '../models/index.js';

const TEST_CALLEES: ReadonlySet<string> = new Set(['it', 'test']);
const COMPONENT_INSTANCE = 'componentInstance';
const UNTITLED_TEST = '<untitled test>';

interface RefAccumulator {
  readonly testTitle: string;
  readonly testLine: number;
  readonly memberName: string;
  weight: number;
}

function stringArgument(args: unknown): string | undefined {
  if (!Array.isArray(args) || args.length === 0) return undefined;
  const first = args[0];
  if (!isNode(first)) return undefined;
  if (
    (first.type === 'Literal' || first.type === 'StringLiteral') &&
    typeof first.value === 'string'
  ) {
    return first.value;
  }
  return undefined;
}

function calleeIdentifier(callee: unknown): string | undefined {
  if (!isNode(callee)) return undefined;
  if (typeof callee.name === 'string') return callee.name;
  if (MEMBER_TYPES.has(callee.type) && isNode(callee.object)) {
    const objectName = callee.object.name;
    if (typeof objectName === 'string') return objectName;
  }
  return undefined;
}

function collectInstanceNames(
  program: AstNodeLike,
  className: string
): ReadonlySet<string> {
  const names = new Set<string>();

  walkWithParent(program, undefined, (node) => {
    if (node.type !== 'VariableDeclarator') return;
    const id = node.id;
    if (!isNode(id) || typeof id.name !== 'string') return;
    if (typeReferenceName(id) !== className) return;
    names.add(id.name);
  });

  return names;
}

function collectTests(program: AstNodeLike, locator: Locator): SpecTest[] {
  const tests: SpecTest[] = [];

  walkWithParent(program, undefined, (node) => {
    if (node.type !== 'CallExpression') return;
    const callee = calleeIdentifier(node.callee);
    if (!callee || !TEST_CALLEES.has(callee)) return;

    const start = spanOffset(node, 'start');
    const at = locator.location(start);
    tests.push({
      title: stringArgument(node.arguments) ?? UNTITLED_TEST,
      line: at.line,
      column: at.column,
      start,
      end: spanOffset(node, 'end'),
    });
  });

  return tests;
}

function enclosingTest(
  tests: readonly SpecTest[],
  offset: number
): SpecTest | undefined {
  let innermost: SpecTest | undefined;
  for (const test of tests) {
    if (offset < test.start || offset >= test.end) continue;
    if (!innermost || test.start > innermost.start) innermost = test;
  }
  return innermost;
}

function isInstanceReceiver(
  object: unknown,
  instanceNames: ReadonlySet<string>
): boolean {
  if (!isNode(object)) return false;
  if (typeof object.name === 'string') return instanceNames.has(object.name);
  if (MEMBER_TYPES.has(object.type)) {
    return keyName(object.property) === COMPONENT_INSTANCE;
  }
  return false;
}

interface SpecRefContext {
  readonly tests: readonly SpecTest[];
  readonly instanceNames: ReadonlySet<string>;
  readonly memberNames: ReadonlySet<string>;
  readonly tally: Map<string, RefAccumulator>;
}

function recordSpecRef(node: AstNodeLike, ctx: SpecRefContext): void {
  if (!MEMBER_TYPES.has(node.type) || node.computed === true) return;
  if (!isInstanceReceiver(node.object, ctx.instanceNames)) return;

  const memberName = keyName(node.property);
  if (!ctx.memberNames.has(memberName)) return;

  const owner = enclosingTest(ctx.tests, spanOffset(node, 'start'));
  if (!owner) return;

  const key = `${owner.line}:${memberName}`;
  const existing = ctx.tally.get(key);
  if (existing) {
    existing.weight++;
    return;
  }
  ctx.tally.set(key, {
    testTitle: owner.title,
    testLine: owner.line,
    memberName,
    weight: 1,
  });
}

function tallyRefs(program: AstNodeLike, ctx: SpecRefContext): void {
  walkWithParent(program, undefined, (node) => recordSpecRef(node, ctx));
}

export interface AnalyzeSpecInput {
  readonly program: AstNodeLike;
  readonly locator: Locator;
  readonly className: string | null;
  readonly memberNames: ReadonlySet<string>;
}

export function analyzeSpec(input: AnalyzeSpecInput): SpecAnalysis {
  const tests = collectTests(input.program, input.locator);
  if (!input.className || input.memberNames.size === 0) {
    return { tests, refs: [] };
  }

  const instanceNames = collectInstanceNames(input.program, input.className);
  const tally = new Map<string, RefAccumulator>();
  tallyRefs(input.program, {
    tests,
    instanceNames,
    memberNames: input.memberNames,
    tally,
  });

  return { tests, refs: Array.from(tally.values()) };
}
