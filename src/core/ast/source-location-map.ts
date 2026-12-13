import ts from 'typescript';
import type { LocationMap } from '../models/source-location.js';

const DEFAULT_SOURCE_FILE_NAME = 'config.ts';

const getPropertyName = (name: ts.PropertyName): string | null => {
  if (ts.isIdentifier(name)) {
    return name.text;
  }
  if (ts.isStringLiteral(name)) {
    return name.text;
  }
  return null;
};

export const parseSourceFile = (
  content: string,
  fileName: string
): ts.SourceFile =>
  ts.createSourceFile(fileName, content, ts.ScriptTarget.Latest, true);

interface LocationVisitContext {
  readonly sourceFile: ts.SourceFile;
  readonly map: LocationMap;
}

function recordNodeLocation(
  ctx: LocationVisitContext,
  node: ts.Node,
  path: readonly string[]
): void {
  const { line, character } = ctx.sourceFile.getLineAndCharacterOfPosition(
    node.getStart()
  );
  ctx.map[path.join('.')] = { line: line + 1, column: character + 1 };
}

function visitLocationNode(
  ctx: LocationVisitContext,
  node: ts.Node,
  currentPath: readonly string[]
): void {
  if (ts.isPropertyAssignment(node) && node.name) {
    const name = getPropertyName(node.name);
    if (name) {
      const nextPath = [...currentPath, name];
      recordNodeLocation(ctx, node.name, nextPath);
      visitLocationNode(ctx, node.initializer, nextPath);
      return;
    }
  }

  if (ts.isObjectLiteralExpression(node)) {
    node.properties.forEach((prop) => visitLocationNode(ctx, prop, currentPath));
    return;
  }

  if (ts.isArrayLiteralExpression(node)) {
    visitArrayLiteral(ctx, node, currentPath);
    return;
  }

  if (ts.isExportAssignment(node)) {
    visitLocationNode(ctx, node.expression, currentPath);
    return;
  }

  if (ts.isExpressionStatement(node)) {
    const target = ts.isParenthesizedExpression(node.expression)
      ? node.expression.expression
      : node.expression;
    visitLocationNode(ctx, target, currentPath);
    return;
  }

  ts.forEachChild(node, (child) => visitLocationNode(ctx, child, currentPath));
}

function visitArrayLiteral(
  ctx: LocationVisitContext,
  node: ts.ArrayLiteralExpression,
  currentPath: readonly string[]
): void {
  node.elements.forEach((elem, idx) => {
    const nextPath = [...currentPath, String(idx)];
    recordNodeLocation(ctx, elem, nextPath);
    visitLocationNode(ctx, elem, nextPath);
  });
}

export const generateLocationMap = (sourceFile: ts.SourceFile): LocationMap => {
  const ctx: LocationVisitContext = { sourceFile, map: {} };
  visitLocationNode(ctx, sourceFile, []);
  return ctx.map;
};

export const ASTUtils = {
  parse: (
    content: string,
    fileName: string = DEFAULT_SOURCE_FILE_NAME
  ): ts.SourceFile => parseSourceFile(content, fileName),
  generateLocationMap,
};
