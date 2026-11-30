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

const RXJS_IMPORT_PATTERNS: readonly RegExp[] = [
  /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]rxjs['"]/g,
  /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]rxjs\/[^'"]+['"]/g,
];

function splitImportSpecifiers(clause: string): string[] {
  return clause
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function extractRxjsImportSpecifiers(sourceText: string): string[] {
  const specifiers: string[] = [];
  for (const pattern of RXJS_IMPORT_PATTERNS) {
    for (const match of sourceText.matchAll(pattern)) {
      specifiers.push(...splitImportSpecifiers(match[1] ?? ''));
    }
  }
  return specifiers;
}

function buildAliasPattern(exportedName: string): RegExp {
  return new RegExp(`^${exportedName}(?:\\s+as\\s+([A-Za-z_$][\\w$]*))?$`);
}

function recordMatchingAliases(
  specifier: string,
  aliasPatterns: ReadonlyMap<string, RegExp>,
  result: Map<string, Set<string>>
): void {
  for (const [exportedName, aliasPattern] of aliasPatterns) {
    const match = aliasPattern.exec(specifier);
    if (match) result.get(exportedName)!.add(match[1] ?? exportedName);
  }
}

export function collectRxjsAliases(
  sourceText: string | undefined,
  exportedName: string
): Set<string> {
  const names = new Set<string>([exportedName]);
  if (typeof sourceText !== 'string' || sourceText.length === 0) return names;

  const aliasPattern = buildAliasPattern(exportedName);
  for (const specifier of extractRxjsImportSpecifiers(sourceText)) {
    const match = aliasPattern.exec(specifier);
    if (match) names.add(match[1] ?? exportedName);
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

  const aliasPatterns = new Map<string, RegExp>(
    [...exportedNames].map((name) => [name, buildAliasPattern(name)])
  );

  for (const specifier of extractRxjsImportSpecifiers(sourceText)) {
    recordMatchingAliases(specifier, aliasPatterns, result);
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

function isHttpClientVerbCall(
  methodName: string,
  receiverObj: AstNode | null
): boolean {
  if (
    !HTTP_CLIENT_VERBS.has(methodName) ||
    !isMemberExpressionLike(receiverObj)
  ) {
    return false;
  }
  return HTTP_CLIENT_PROP_NAMES.has(getStaticPropertyName(receiverObj));
}

function hasHttpActionPrefix(methodName: string): boolean {
  const lower = methodName.toLowerCase();
  return HTTP_ACTION_PREFIXES.some(
    (prefix) => lower.startsWith(prefix) && methodName.length > prefix.length
  );
}

export function isLikelyHttpObservable(
  sourceCall: AstNode | null | undefined
): boolean {
  const node = unwrapNode(sourceCall);
  if (node?.type !== 'CallExpression') return false;

  const callee = unwrapNode(node.callee);
  if (!isMemberExpressionLike(callee)) return false;

  const methodName = getStaticPropertyName(callee);
  if (!methodName) return false;

  const receiverObj = unwrapNode(callee?.object);
  if (isHttpClientVerbCall(methodName, receiverObj)) return true;

  const hasArgs = Array.isArray(node.arguments) && node.arguments.length > 0;
  return hasArgs && hasHttpActionPrefix(methodName);
}
