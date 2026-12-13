import type { Program } from 'oxc-parser';
import { Locator } from '../../core/index.js';
import {
  FUNCTION_TYPES,
  NAMED_MEMBER_PARENTS,
  NON_CHILD_KEYS,
  appendChildNodes,
  isNode,
  resolveFunctionName,
  spanOffset,
  walkWithParent,
} from '../execution/ast-functions.js';
import type {
  AstNodeLike,
  FunctionComplexity,
} from '../models/index.js';


const CYCLOMATIC_DECISIONS: ReadonlySet<string> = new Set([
  'IfStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'CatchClause',
  'ConditionalExpression',
]);

const LOOP_TYPES: ReadonlySet<string> = new Set([
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
]);

const LOGICAL_OPERATORS: ReadonlySet<string> = new Set(['&&', '||', '??']);

function isCyclomaticDecision(node: AstNodeLike): boolean {
  if (CYCLOMATIC_DECISIONS.has(node.type)) return true;
  if (node.type === 'SwitchCase') return isNode(node.test);
  if (node.type === 'LogicalExpression') {
    return typeof node.operator === 'string' && LOGICAL_OPERATORS.has(node.operator);
  }
  return false;
}

function computeCyclomatic(body: AstNodeLike): number {
  let count = 1;
  const stack: AstNodeLike[] = [body];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;
    if (node !== body && FUNCTION_TYPES.has(node.type)) continue;
    if (isCyclomaticDecision(node)) count++;
    appendChildNodes(node, stack);
  }

  return count;
}

interface CognitiveState {
  total: number;
}

function visitFieldValue(
  value: unknown,
  nesting: number,
  state: CognitiveState
): void {
  if (!Array.isArray(value)) {
    visitCognitiveNode(value, nesting, state);
    return;
  }
  for (let i = 0; i < value.length; i++) {
    visitCognitiveNode(value[i], nesting, state);
  }
}

function visitNodeChildren(
  node: AstNodeLike,
  nesting: number,
  state: CognitiveState
): void {
  for (const key in node) {
    if (NON_CHILD_KEYS.has(key)) continue;
    visitFieldValue(node[key], nesting, state);
  }
}

function visitNestedChildren(
  node: AstNodeLike,
  nesting: number,
  state: CognitiveState
): void {
  for (const key in node) {
    if (NON_CHILD_KEYS.has(key)) continue;
    const childNesting = key === 'body' ? nesting + 1 : nesting;
    visitFieldValue(node[key], childNesting, state);
  }
}

function visitElseBranch(
  alternate: unknown,
  nesting: number,
  state: CognitiveState
): void {
  if (!isNode(alternate)) return;
  state.total += 1;
  if (alternate.type === 'IfStatement') {
    visitCognitiveNode(alternate.test, nesting, state);
    visitCognitiveNode(alternate.consequent, nesting + 1, state);
    visitElseBranch(alternate.alternate, nesting, state);
    return;
  }
  visitCognitiveNode(alternate, nesting + 1, state);
}

function visitIfStatement(
  node: AstNodeLike,
  nesting: number,
  state: CognitiveState
): void {
  state.total += 1 + nesting;
  visitCognitiveNode(node.test, nesting, state);
  visitCognitiveNode(node.consequent, nesting + 1, state);
  visitElseBranch(node.alternate, nesting, state);
}

function visitConditionalExpression(
  node: AstNodeLike,
  nesting: number,
  state: CognitiveState
): void {
  state.total += 1 + nesting;
  visitCognitiveNode(node.test, nesting, state);
  visitCognitiveNode(node.consequent, nesting + 1, state);
  visitCognitiveNode(node.alternate, nesting + 1, state);
}

function visitSwitchStatement(
  node: AstNodeLike,
  nesting: number,
  state: CognitiveState
): void {
  state.total += 1 + nesting;
  visitCognitiveNode(node.discriminant, nesting, state);
  visitFieldValue(node.cases, nesting + 1, state);
}

function visitLogicalChain(
  value: unknown,
  nesting: number,
  ctx: { readonly state: CognitiveState; readonly parentOperator: string | null }
): void {
  if (!isNode(value) || value.type !== 'LogicalExpression') {
    visitCognitiveNode(value, nesting, ctx.state);
    return;
  }
  const operator = typeof value.operator === 'string' ? value.operator : null;
  if (operator !== null && operator !== ctx.parentOperator) ctx.state.total += 1;
  const nextCtx = { state: ctx.state, parentOperator: operator };
  visitLogicalChain(value.left, nesting, nextCtx);
  visitLogicalChain(value.right, nesting, nextCtx);
}

function visitCognitiveNode(
  value: unknown,
  nesting: number,
  state: CognitiveState
): void {
  if (!isNode(value)) return;
  const type = value.type;
  if (FUNCTION_TYPES.has(type)) return;
  if (type === 'IfStatement') return visitIfStatement(value, nesting, state);
  if (type === 'ConditionalExpression') {
    return visitConditionalExpression(value, nesting, state);
  }
  if (type === 'SwitchStatement') return visitSwitchStatement(value, nesting, state);
  if (type === 'LogicalExpression') {
    return visitLogicalChain(value, nesting, { state, parentOperator: null });
  }
  if (type === 'CatchClause' || LOOP_TYPES.has(type)) {
    state.total += 1 + nesting;
    visitNestedChildren(value, nesting, state);
    return;
  }
  visitNodeChildren(value, nesting, state);
}

function computeCognitive(body: AstNodeLike): number {
  const state: CognitiveState = { total: 0 };
  visitCognitiveNode(body, 0, state);
  return state.total;
}

function functionBody(node: AstNodeLike): AstNodeLike | undefined {
  return isNode(node.body) ? node.body : undefined;
}

function buildFunctionComplexity(
  node: AstNodeLike,
  parent: AstNodeLike | undefined,
  locator: Locator
): FunctionComplexity | null {
  const body = functionBody(node);
  if (!body) return null;

  const { name, kind } = resolveFunctionName(node, parent);
  const locationNode =
    parent && NAMED_MEMBER_PARENTS.has(parent.type) ? parent : node;
  const start = locator.location(spanOffset(locationNode, 'start'));
  const end = locator.location(spanOffset(node, 'end'));

  return {
    name,
    kind,
    line: start.line,
    column: start.column,
    endLine: end.line,
    lineCount: end.line - start.line + 1,
    cyclomatic: computeCyclomatic(body),
    cognitive: computeCognitive(body),
  };
}

export function computeFileComplexity(
  program: Program,
  locator: Locator
): readonly FunctionComplexity[] {
  const out: FunctionComplexity[] = [];
  if (!isNode(program)) return out;

  walkWithParent(program, undefined, (node, parent) => {
    if (!FUNCTION_TYPES.has(node.type)) return;
    const metrics = buildFunctionComplexity(node, parent, locator);
    if (metrics) out.push(metrics);
  });

  return out;
}
