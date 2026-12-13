/**
 * @fileoverview Class body, method, constructor, and parameter AST inspectors.
 */
import type { AstNode } from '../models/index.js';
import { unwrapNode } from './ast-navigation.js';

export function isConstructorMethod(def: AstNode | null | undefined): boolean {
  if (!def) return false;
  if (def.kind === 'constructor') return true;
  const key = def.key;
  if (key?.type === 'Identifier' && key.name === 'constructor') return true;
  if (key?.type === 'Literal' && key.value === 'constructor') return true;
  return false;
}

export function isMethodDefinition(
  member: AstNode | null | undefined
): boolean {
  if (!member) return false;
  const t = member.type;
  return (
    t === 'MethodDefinition' ||
    t === 'TSAbstractMethodDefinition' ||
    t === 'ClassMethod' ||
    t === 'MethodDeclaration'
  );
}

export function getConstructorMember(classBody: AstNode[]): AstNode | null {
  for (const m of classBody) {
    if (!m) continue;
    if (!isMethodDefinition(m)) continue;
    if (isConstructorMethod(m)) return m;
  }
  return null;
}

export function getMethodBody(def: AstNode | null | undefined): AstNode | null {
  if (!def) return null;
  const value = (def.value ?? def) as AstNode;
  return (value?.body as AstNode) ?? null;
}

export function getMethodName(def: AstNode | null | undefined): string {
  const key = def?.key;
  if (!key) return '<method>';
  if (key.type === 'Identifier') return (key.name as string) ?? '<method>';
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
  return '<method>';
}

export function getClassBody(classNode: AstNode | null | undefined): AstNode[] {
  if (!classNode) return [];
  const body = classNode.body;
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object' && 'body' in body) {
    const inner = (body as { body?: AstNode[] }).body;
    if (Array.isArray(inner)) return inner;
  }
  return [];
}

export function getParamsArray(
  funcNode: AstNode | null | undefined
): AstNode[] {
  if (!funcNode) return [];
  const params = funcNode.params;
  if (Array.isArray(params)) return params;
  if (params && typeof params === 'object') {
    if (
      'items' in params &&
      Array.isArray((params as { items?: unknown }).items)
    ) {
      return (params as { items: AstNode[] }).items;
    }
    if (
      'elements' in params &&
      Array.isArray((params as { elements?: unknown }).elements)
    ) {
      return (params as { elements: AstNode[] }).elements;
    }
  }
  return [];
}

function getIdentifierName(node: AstNode | null | undefined): string {
  const unwrapped = unwrapNode(node);
  return unwrapped?.type === 'Identifier'
    ? ((unwrapped.name as string) ?? '')
    : '';
}

function extractTypeReferenceName(typeName: unknown): string {
  if (typeof typeName === 'string') return typeName;
  if (!typeName || typeof typeName !== 'object') return '';

  const node = typeName as AstNode;
  if (node.type === 'Identifier') return (node.name as string) ?? '';
  if (node.type === 'TSQualifiedName') {
    return ((node.right as AstNode)?.name as string) ?? '';
  }
  return '';
}

export function getParamIdentifierName(
  param: AstNode | null | undefined
): string {
  const p = unwrapNode(param);
  if (!p) return '';

  if (p.type === 'Identifier') return (p.name as string) ?? '';
  if (p.type === 'TSParameterProperty') {
    return getParamIdentifierName(p.parameter as AstNode);
  }
  if (p.type === 'AssignmentPattern') return getIdentifierName(p.left);
  if (p.type === 'RestElement') return getIdentifierName(p.argument);
  return '';
}

export function getParamTypeName(param: AstNode | null | undefined): string {
  const p = unwrapNode(param);
  if (!p) return '';
  if (p.type === 'TSParameterProperty') {
    return getParamTypeName(p.parameter as AstNode);
  }

  const typeAnnotation = p.typeAnnotation;
  const typeNode = unwrapNode(typeAnnotation?.typeAnnotation ?? typeAnnotation);
  if (
    !typeNode ||
    (typeNode.type !== 'TSTypeReference' && typeNode.type !== 'TypeReference')
  ) {
    return '';
  }

  return extractTypeReferenceName(typeNode.typeName ?? typeNode.name);
}
