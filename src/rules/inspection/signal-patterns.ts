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

export function isAllowedEffectCall(
  callExprRaw: AstNode | null | undefined
): boolean {
  const callExpr = unwrapNode(callExprRaw);
  if (!callExpr || callExpr.type !== 'CallExpression') return false;

  const args = callExpr.arguments;
  if (!Array.isArray(args) || args.length < 2) return false;

  const options = unwrapNode(args[1]);
  if (!options || options.type !== 'ObjectExpression') return false;

  const injectorProp = getObjectProperty(options, 'injector');
  if (injectorProp && !isLiteralNullOrUndefined(injectorProp.value as AstNode)) {
    return true;
  }

  const manualCleanupProp = getObjectProperty(options, 'manualCleanup');
  if (manualCleanupProp && isLiteralTrue(manualCleanupProp.value as AstNode)) {
    return true;
  }

  return false;
}

export function findEffectCalls(root: AstNode | null | undefined): AstNode[] {
  if (!root) return [];
  const hits: AstNode[] = [];
  const stack: AstNode[] = [root];

  while (stack.length) {
    const node = stack.pop()!;
    const n = unwrapNode(node);
    if (!n) continue;

    if (n.type === 'CallExpression') {
      if (isCalleeNamed(n.callee, 'effect') && !isAllowedEffectCall(n)) {
        hits.push(n);
      }
    }

    for (const child of childNodes(n)) {
      stack.push(child);
    }
  }

  return hits;
}
