import type { TemplateAst } from '../../core/index.js';
import ts from 'typescript';

const SIGNAL_FACTORY_NAMES = new Set([
  'signal',
  'computed',
  'linkedSignal',
  'input',
  'model',
  'toSignal',
  'viewChild',
  'viewChildren',
  'contentChild',
  'contentChildren',
]);

const REQUIRED_VARIANT_BASES = new Set([
  'input',
  'viewChild',
  'contentChild',
]);

const TEMPLATE_IDENT_RE = /\b([a-zA-Z_$][a-zA-Z0-9_$]*)\b/g;
const INTERPOLATION_RE = /\{\{([\s\S]*?)\}\}/g;

function isPrivateOrProtectedMember(member: ts.ClassElement): boolean {
  if (!ts.canHaveModifiers(member)) return false;
  const mods = ts.getModifiers(member);
  if (!mods) return false;
  return mods.some(
    (m) =>
      m.kind === ts.SyntaxKind.PrivateKeyword ||
      m.kind === ts.SyntaxKind.ProtectedKeyword
  );
}

function getNamedMemberText(name: ts.PropertyName | undefined): string | undefined {
  if (!name || ts.isPrivateIdentifier(name)) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
    return name.text;
  }
  return undefined;
}

function collectClassPublicMembers(
  classDecl: ts.ClassDeclaration,
  members: Set<string>
): void {
  for (const member of classDecl.members) {
    if (isPrivateOrProtectedMember(member)) continue;
    const nameText = getNamedMemberText(member.name);
    if (nameText) members.add(nameText);
  }
}

export function extractPublicMembers(
  sourceFile: ts.SourceFile
): ReadonlySet<string> {
  const members = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (ts.isClassDeclaration(statement)) {
      collectClassPublicMembers(statement, members);
    }
  }
  return members;
}

function getSignalFactoryName(expr: ts.Expression): string | undefined {
  const unwrapped =
    ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr)
      ? expr.expression
      : expr;

  if (!ts.isCallExpression(unwrapped)) return undefined;

  const callee = unwrapped.expression;
  if (ts.isIdentifier(callee)) return callee.text;

  if (ts.isPropertyAccessExpression(callee)) {
    if (
      ts.isIdentifier(callee.expression) &&
      REQUIRED_VARIANT_BASES.has(callee.expression.text)
    ) {
      return callee.expression.text;
    }
    return callee.name.text;
  }

  return undefined;
}

function collectClassSignalMembers(
  classDecl: ts.ClassDeclaration,
  members: Set<string>
): void {
  for (const member of classDecl.members) {
    if (!ts.isPropertyDeclaration(member) || !member.initializer) continue;
    const nameText = getNamedMemberText(member.name);
    if (!nameText) continue;
    const factoryName = getSignalFactoryName(member.initializer);
    if (factoryName && SIGNAL_FACTORY_NAMES.has(factoryName)) {
      members.add(nameText);
    }
  }
}

export function extractSignalMembers(
  sourceFile: ts.SourceFile
): ReadonlySet<string> {
  const members = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (ts.isClassDeclaration(statement)) {
      collectClassSignalMembers(statement, members);
    }
  }
  return members;
}

function extractIdentifiersFromExprString(
  expr: string,
  refs: Set<string>
): void {
  TEMPLATE_IDENT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TEMPLATE_IDENT_RE.exec(expr)) !== null) {
    refs.add(match[1]);
  }
}

function collectAttributeReferences(attrs: unknown[], refs: Set<string>): void {
  for (const attr of attrs) {
    const a = attr as Record<string, unknown>;
    const attrName = typeof a['name'] === 'string' ? a['name'] : '';
    if (attrName.startsWith('(')) continue;
    const value = a['value'];
    if (typeof value === 'string' && value) {
      extractIdentifiersFromExprString(value, refs);
    }
  }
}

function collectInterpolationReferences(text: string, refs: Set<string>): void {
  INTERPOLATION_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INTERPOLATION_RE.exec(text)) !== null) {
    extractIdentifiersFromExprString(m[1], refs);
  }
}

function walkTemplateNode(node: unknown, refs: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  const n = node as Record<string, unknown>;

  if (Array.isArray(n['attrs'])) {
    collectAttributeReferences(n['attrs'] as unknown[], refs);
  }
  if (typeof n['value'] === 'string' && n['value']) {
    collectInterpolationReferences(n['value'], refs);
  }
  if (Array.isArray(n['children'])) {
    for (const child of n['children'] as unknown[]) {
      walkTemplateNode(child, refs);
    }
  }
}

export function extractTemplateReferences(
  templateAst: TemplateAst
): ReadonlySet<string> {
  const refs = new Set<string>();
  for (const node of templateAst.rootNodes) {
    walkTemplateNode(node, refs);
  }
  return refs;
}
