/**
 * @fileoverview RxJS subscription, teardown operator, alias, and HTTP observable inspectors.
 */
import type { AstNode } from '../models/index.js';
import {
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
} from './ast-navigation.js';

export const VALID_TEARDOWN_OPERATORS: ReadonlySet<string> = new Set([
  'takeUntilDestroyed',
  'takeUntil',
  'take',
  'first',
  'takeWhile',
]);

const HTTP_CLIENT_VERBS: ReadonlySet<string> = new Set([
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'head',
  'options',
  'jsonp',
  'request',
]);

const HTTP_CLIENT_PROP_NAMES: ReadonlySet<string> = new Set([
  'http',
  'httpClient',
  '_http',
  '_httpClient',
]);

const HTTP_ACTION_PREFIXES: readonly string[] = [
  'get',
  'fetch',
  'load',
  'save',
  'create',
  'update',
  'delete',
  'remove',
  'submit',
  'send',
  'post',
  'put',
  'patch',
  'upload',
  'download',
];

export function isSubscribeCall(node: AstNode | null | undefined): boolean {
  const callee = unwrapNode(node?.callee);
  if (!isMemberExpressionLike(callee)) return false;
  return getStaticPropertyName(callee) === 'subscribe';
}

export function collectRxjsAliases(
  sourceText: string | undefined,
  exportedName: string
): Set<string> {
  const names = new Set<string>([exportedName]);
  if (typeof sourceText !== 'string' || sourceText.length === 0) return names;

  const patterns: RegExp[] = [
    /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]rxjs['"]/g,
    /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]rxjs\/[^'"]+['"]/g,
  ];

  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(sourceText)) !== null) {
      const inside = match[1] ?? '';
      const parts = inside
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      for (const part of parts) {
        const m = new RegExp(
          `^${exportedName}(?:\\s+as\\s+([A-Za-z_$][\\w$]*))?$`
        ).exec(part);
        if (!m) continue;
        names.add(m[1] ?? exportedName);
      }
    }
  }

  return names;
}

export function collectAllRxjsAliases(
  sourceText: string | undefined,
  exportedNames: ReadonlySet<string>
): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>(
    [...exportedNames].map((name) => [name, new Set([name])])
  );

  if (typeof sourceText !== 'string' || sourceText.length === 0) return result;

  const aliasPatternsByName = new Map<string, RegExp>(
    [...exportedNames].map((name) => [
      name,
      new RegExp(`^${name}(?:\\s+as\\s+([A-Za-z_$][\\w$]*))?$`),
    ])
  );

  const importPatterns: RegExp[] = [
    /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]rxjs['"]/g,
    /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]rxjs\/[^'"]+['"]/g,
  ];

  for (const importPattern of importPatterns) {
    let importMatch: RegExpExecArray | null;
    while ((importMatch = importPattern.exec(sourceText)) !== null) {
      const specifiers = (importMatch[1] ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      for (const specifier of specifiers) {
        for (const [exportedName, aliasPattern] of aliasPatternsByName) {
          const aliasMatch = aliasPattern.exec(specifier);
          if (!aliasMatch) continue;
          result.get(exportedName)!.add(aliasMatch[1] ?? exportedName);
        }
      }
    }
  }

  return result;
}

export function getOperatorNameFromPipeArg(
  arg: AstNode | null | undefined
): string {
  const node = unwrapNode(arg);
  if (!node) return '';

  if (node.type === 'Identifier') return (node.name as string) ?? '';

  if (node.type === 'CallExpression') {
    const callee = unwrapNode(node.callee);
    if (callee?.type === 'Identifier') return (callee.name as string) ?? '';
    if (isMemberExpressionLike(callee)) return getStaticPropertyName(callee);
    return '';
  }

  if (isMemberExpressionLike(node)) return getStaticPropertyName(node);

  return '';
}

export function hasTeardownInPipeCall(pipeCall: AstNode): boolean {
  const args = pipeCall.arguments;
  if (!Array.isArray(args)) return false;

  for (const arg of args) {
    if (VALID_TEARDOWN_OPERATORS.has(getOperatorNameFromPipeArg(arg))) {
      return true;
    }
  }
  return false;
}

export function hasTeardownInReceiverChain(
  receiverExpr: AstNode | null | undefined
): boolean {
  let current = receiverExpr;

  while (current) {
    const node = unwrapNode(current);
    if (!node || node.type !== 'CallExpression') break;

    const callee = unwrapNode(node.callee);
    if (!isMemberExpressionLike(callee)) break;

    if (
      getStaticPropertyName(callee) === 'pipe' &&
      hasTeardownInPipeCall(node)
    ) {
      return true;
    }

    current = callee?.object;
  }

  return false;
}

export function findObservableSourceCall(
  receiverExpr: AstNode | null | undefined
): AstNode | null {
  let current: AstNode | null | undefined = receiverExpr;
  while (current) {
    const node = unwrapNode(current);
    if (!node || node.type !== 'CallExpression') break;

    const callee = unwrapNode(node.callee);
    if (!isMemberExpressionLike(callee)) break;

    if (getStaticPropertyName(callee) !== 'pipe') return node;

    current = callee?.object;
  }
  return null;
}

export function isLikelyHttpObservable(
  sourceCall: AstNode | null | undefined
): boolean {
  if (!sourceCall) return false;

  const node = unwrapNode(sourceCall);
  if (!node || node.type !== 'CallExpression') return false;

  const callee = unwrapNode(node.callee);
  if (!isMemberExpressionLike(callee)) return false;

  const methodName = getStaticPropertyName(callee);
  if (!methodName) return false;

  const receiverObj = unwrapNode(callee?.object);
  const args = Array.isArray(node.arguments) ? node.arguments : [];

  if (
    HTTP_CLIENT_VERBS.has(methodName) &&
    isMemberExpressionLike(receiverObj)
  ) {
    const httpPropName = getStaticPropertyName(receiverObj);
    if (HTTP_CLIENT_PROP_NAMES.has(httpPropName)) return true;
  }

  if (args.length > 0) {
    const lower = methodName.toLowerCase();
    for (const prefix of HTTP_ACTION_PREFIXES) {
      if (lower.startsWith(prefix) && methodName.length > prefix.length) {
        return true;
      }
    }
  }

  return false;
}
