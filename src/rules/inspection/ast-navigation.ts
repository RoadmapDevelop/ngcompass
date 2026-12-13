/**
 * @fileoverview Pure OXC/ESTree AST navigation and value-unwrapping inspectors.
 */
import type { AstNode } from '../models/index.js';

/**
 * Bridges strongly typed parser AST nodes (e.g. Oxc/ESTree nodes) into the
 * structural AstNode view used by pure rule-inspection helpers.
 */
export function asAstNode(node: object): AstNode {
  return node as AstNode;
}

const SKIP_CHILD_KEYS: ReadonlySet<string> = new Set([
  'parent',
  'span',
  'loc',
  'range',
  'start',
  'end',
  'type',
]);

export function unwrapNode(node: AstNode | null | undefined): AstNode | null {
  let current: AstNode | null | undefined = node;
  while (current) {
    const t = current.type;
    if (
      t === 'ChainExpression' ||
      t === 'TSNonNullExpression' ||
      t === 'TSAsExpression' ||
      t === 'ParenthesizedExpression' ||
      t === 'TSInstantiationExpression' ||
      t === 'TSSatisfiesExpression'
    ) {
      current = current.expression;
      continue;
    }
    break;
  }
  return current ?? null;
}

export function isMemberExpressionLike(
  node: AstNode | null | undefined
): boolean {
  const t = node?.type;
  return (
    t === 'MemberExpression' ||
    t === 'StaticMemberExpression' ||
    t === 'OptionalMemberExpression'
  );
}

export function getStaticPropertyName(
  member: AstNode | null | undefined
): string {
  if (!member) return '';
  const prop = member.property;
  if (!prop) return '';

  if (!member.computed) return (prop.name as string) ?? '';

  if (prop.type === 'Literal' && typeof prop.value === 'string') {
    return prop.value;
  }

  return '';
}

export function getNodeStart(node: AstNode | null | undefined): number {
  if (!node) return 0;
  return (node.start as number) ?? (node.span?.start as number) ?? 0;
}

export function isCalleeNamed(
  calleeRaw: AstNode | null | undefined,
  name: string
): boolean {
  const callee = unwrapNode(calleeRaw);
  if (!callee) return false;

  if (callee.type === 'Identifier') return (callee.name ?? '') === name;

  if (isMemberExpressionLike(callee)) {
    return getStaticPropertyName(callee) === name;
  }

  return false;
}

export function getCalleeName(callExprRaw: AstNode | null | undefined): string {
  const call = unwrapNode(callExprRaw);
  if (!call || call.type !== 'CallExpression') return '';

  const callee = unwrapNode(call.callee);
  if (callee?.type === 'Identifier') return (callee.name as string) ?? '';
  if (isMemberExpressionLike(callee)) return getStaticPropertyName(callee);

  return '';
}

function getPropertyKeyName(key: AstNode | null | undefined): string {
  if (!key) return '';
  if (key.type === 'Identifier') return (key.name as string) ?? '';
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
  return '';
}

export function getObjectProperty(
  objExpr: AstNode | null | undefined,
  name: string
): AstNode | null {
  if (
    objExpr?.type !== 'ObjectExpression' ||
    !Array.isArray(objExpr.properties)
  ) {
    return null;
  }

  for (const prop of objExpr.properties) {
    if (prop?.type !== 'Property') continue;
    if (getPropertyKeyName(prop.key) === name) return prop;
  }

  return null;
}

export function isLiteralTrue(node: AstNode | null | undefined): boolean {
  const n = unwrapNode(node);
  return Boolean(n && n.type === 'Literal' && n.value === true);
}

export function isLiteralNullOrUndefined(
  node: AstNode | null | undefined
): boolean {
  const n = unwrapNode(node);
  if (!n) return true;
  if (n.type === 'Literal' && n.value === null) return true;
  if (n.type === 'Identifier' && n.name === 'undefined') return true;
  return false;
}

function* yieldObjectElements(items: readonly unknown[]): Iterable<AstNode> {
  for (const el of items) {
    if (el && typeof el === 'object') yield el as AstNode;
  }
}

function* yieldPropertyChildren(value: unknown): Iterable<AstNode> {
  if (!value) return;
  if (Array.isArray(value)) {
    yield* yieldObjectElements(value);
    return;
  }
  if (typeof value === 'object' && (value as AstNode).type) {
    yield value as AstNode;
  }
}

export function* childNodes(
  node: AstNode | null | undefined
): Iterable<AstNode> {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    yield* yieldObjectElements(node);
    return;
  }

  for (const key in node) {
    if (SKIP_CHILD_KEYS.has(key)) continue;
    yield* yieldPropertyChildren((node as Record<string, unknown>)[key]);
  }
}

export function getCallbackArg(
  callExpr: AstNode | null | undefined
): AstNode | null {
  const args = callExpr?.arguments;
  if (!Array.isArray(args) || args.length === 0) return null;

  const cb = unwrapNode(args[0]);
  if (!cb) return null;

  if (cb.type === 'ArrowFunctionExpression' || cb.type === 'FunctionExpression') {
    return cb;
  }
  return null;
}

export function getFunctionBody(
  fn: AstNode | null | undefined
): AstNode | null {
  if (!fn) return null;
  const body = fn.body;
  return body ? unwrapNode(body as AstNode) : null;
}

export function getTemplateAbsoluteOffset(
  _context: { template?: { templateStartOffset?: number } },
  nodeStart: number
): number {
  return nodeStart;
}
