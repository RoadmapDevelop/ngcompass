/**
 * @fileoverview Angular signal effect() AST pattern inspectors.
 */
import type { AstNode } from '../models/index.js';
import {
  childNodes,
  getObjectProperty,
  isCalleeNamed,
  isLiteralNullOrUndefined,
  isLiteralTrue,
  unwrapNode,
} from './ast-navigation.js';

function getEffectOptionsObject(
  callExprRaw: AstNode | null | undefined
): AstNode | null {
  const callExpr = unwrapNode(callExprRaw);
  if (callExpr?.type !== 'CallExpression') return null;

  const args = callExpr.arguments;
  if (!Array.isArray(args) || args.length < 2) return null;

  const options = unwrapNode(args[1]);
  return options?.type === 'ObjectExpression' ? options : null;
}

export function isAllowedEffectCall(
  callExprRaw: AstNode | null | undefined
): boolean {
  const options = getEffectOptionsObject(callExprRaw);
  if (!options) return false;

  const injectorProp = getObjectProperty(options, 'injector');
  if (injectorProp && !isLiteralNullOrUndefined(injectorProp.value as AstNode)) {
    return true;
  }

  const manualCleanupProp = getObjectProperty(options, 'manualCleanup');
  return Boolean(
    manualCleanupProp && isLiteralTrue(manualCleanupProp.value as AstNode)
  );
}

function isDisallowedEffectCall(node: AstNode): boolean {
  return (
    node.type === 'CallExpression' &&
    isCalleeNamed(node.callee, 'effect') &&
    !isAllowedEffectCall(node)
  );
}

export function findEffectCalls(root: AstNode | null | undefined): AstNode[] {
  if (!root) return [];
  const hits: AstNode[] = [];
  const stack: AstNode[] = [root];

  while (stack.length > 0) {
    const node = unwrapNode(stack.pop());
    if (!node) continue;

    if (isDisallowedEffectCall(node)) hits.push(node);
    for (const child of childNodes(node)) {
      stack.push(child);
    }
  }

  return hits;
}
