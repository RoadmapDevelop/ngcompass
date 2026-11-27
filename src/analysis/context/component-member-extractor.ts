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

export function extractPublicMembers(
  sourceFile: ts.SourceFile
): ReadonlySet<string> {
  const members = new Set<string>();

  for (const statement of sourceFile.statements) {
    if (!ts.isClassDeclaration(statement)) continue;

    for (const member of statement.members) {
      const mods = ts.canHaveModifiers(member)
        ? ts.getModifiers(member)
        : undefined;
      if (mods) {
        const isPrivateOrProtected = mods.some(
          (m) =>
            m.kind === ts.SyntaxKind.PrivateKeyword ||
            m.kind === ts.SyntaxKind.ProtectedKeyword
        );
        if (isPrivateOrProtected) continue;
      }

      const name = member.name;
      if (!name || ts.isPrivateIdentifier(name)) continue;

      if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
        members.add(name.text);
      }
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

export function extractSignalMembers(
  sourceFile: ts.SourceFile
): ReadonlySet<string> {
  const members = new Set<string>();

  for (const statement of sourceFile.statements) {
    if (!ts.isClassDeclaration(statement)) continue;

    for (const member of statement.members) {
      if (!ts.isPropertyDeclaration(member) || !member.initializer) continue;
      if (!member.name || ts.isPrivateIdentifier(member.name)) continue;

      const factoryName = getSignalFactoryName(member.initializer);
      if (!factoryName || !SIGNAL_FACTORY_NAMES.has(factoryName)) continue;

      if (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name)) {
        members.add(member.name.text);
      }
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

export function extractTemplateReferences(
  templateAst: TemplateAst
): ReadonlySet<string> {
  const refs = new Set<string>();

  function walkNode(node: unknown): void {
    if (!node || typeof node !== 'object') return;
    const n = node as Record<string, unknown>;

    if (Array.isArray(n['attrs'])) {
      for (const attr of n['attrs'] as unknown[]) {
        const a = attr as Record<string, unknown>;
        const attrName = typeof a['name'] === 'string' ? a['name'] : '';
        if (attrName.startsWith('(')) continue;
        const value = a['value'];
        if (typeof value === 'string' && value) {
          extractIdentifiersFromExprString(value, refs);
        }
      }
    }

    if (typeof n['value'] === 'string' && n['value']) {
      INTERPOLATION_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = INTERPOLATION_RE.exec(n['value'])) !== null) {
        extractIdentifiersFromExprString(m[1], refs);
      }
    }

    if (Array.isArray(n['children'])) {
      for (const child of n['children'] as unknown[]) {
        walkNode(child);
      }
    }
  }

  for (const node of templateAst.rootNodes) {
    walkNode(node);
  }

  return refs;
}
