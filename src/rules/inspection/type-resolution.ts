/**
 * @fileoverview TypeScript program, symbol, and Angular decorator type-resolution inspectors.
 */
import ts from 'typescript';
import type {
  AngularTypeIndex,
  RuleContext,
  SourceTextArtifact,
  TypeScriptAstArtifact,
} from '../../core/index.js';
import type { AstNode } from '../models/index.js';
import { getNodeStart } from './ast-navigation.js';

const INJECTABLE_SYMBOL_SUFFIXES: readonly string[] = [
  'Service', 'Facade', 'Store', 'Client', 'Repository', 'Adapter',
  'Controller', 'Provider', 'Registry', 'Logger', 'Router', 'Injector',
  'Handler', 'Interceptor', 'Guard', 'Resolver', 'Validator',
];

const TS_LIB_PATH_MARKER = '/typescript/lib/lib.';
const TS_DOM_LIB_PATH_MARKER = '/typescript/lib/lib.dom';

export function findTsClassAtOxcNode(
  oxcClassNode: AstNode,
  sourceFile: ts.SourceFile | undefined
): ts.ClassDeclaration | undefined {
  if (!sourceFile) return undefined;
  const pos = getNodeStart(oxcClassNode);
  for (const statement of sourceFile.statements) {
    if (
      ts.isClassDeclaration(statement) &&
      statement.pos <= pos &&
      pos <= statement.end
    ) {
      return statement;
    }
  }
  return undefined;
}

export function findTsCallAtPosition(
  sourceFile: ts.SourceFile | undefined,
  position: number
): ts.CallExpression | undefined {
  if (!sourceFile) return undefined;
  let result: ts.CallExpression | undefined;
  const visit = (node: ts.Node): void => {
    if (result) return;
    if (ts.isCallExpression(node) && node.getStart() === position) {
      result = node;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return result;
}

export function findTsNodeAtPosition(
  root: ts.Node,
  pos: number
): ts.Node | undefined {
  if (pos < root.getStart() || pos >= root.getEnd()) return undefined;

  let current: ts.Node = root;

  for (;;) {
    const child = ts.forEachChild(current, (c) => {
      if (pos >= c.getStart() && pos < c.getEnd()) return c;
      return undefined;
    });

    if (!child) break;
    current = child;
  }

  return current;
}

export function resolveSourceFile(
  source: SourceTextArtifact | undefined,
  tsAst: TypeScriptAstArtifact | undefined
): ts.SourceFile | undefined {
  if (tsAst?.sourceFile) return tsAst.sourceFile;
  if (!source?.content) return undefined;
  return ts.createSourceFile(
    source.filePath,
    source.content,
    ts.ScriptTarget.Latest,
    true
  );
}

export function getTsSymbolAtOxcNode(
  oxcNode: AstNode | null | undefined,
  sourceFile: ts.SourceFile | undefined,
  typeChecker: ts.TypeChecker | undefined
): ts.Symbol | undefined {
  if (!oxcNode || !sourceFile || !typeChecker) return undefined;
  try {
    const tsNode = findTsNodeAtPosition(sourceFile, getNodeStart(oxcNode));
    if (!tsNode) return undefined;
    return typeChecker.getSymbolAtLocation(tsNode);
  } catch {
    return undefined;
  }
}

function isAngularComponentOrDirectiveDecorator(
  decorator: ts.Decorator,
  typeChecker: ts.TypeChecker,
  angularTypes: AngularTypeIndex
): boolean {
  const expr = ts.isCallExpression(decorator.expression)
    ? decorator.expression.expression
    : decorator.expression;
  if (!ts.isIdentifier(expr)) return false;
  if (expr.text !== 'Component' && expr.text !== 'Directive') return false;

  const symbol = typeChecker.getSymbolAtLocation(expr);
  const resolved =
    symbol && symbol.flags & ts.SymbolFlags.Alias
      ? typeChecker.getAliasedSymbol(symbol)
      : symbol;
  return angularTypes.isFromAngularCore(resolved);
}

export function isAngularComponentOrDirectiveSource(
  sourceFile: ts.SourceFile | undefined,
  typeChecker: ts.TypeChecker | undefined,
  angularTypes: AngularTypeIndex | undefined
): boolean {
  if (!sourceFile || !typeChecker || !angularTypes) return false;

  for (const statement of sourceFile.statements) {
    if (!ts.isClassDeclaration(statement) || !ts.canHaveDecorators(statement)) {
      continue;
    }
    const decorators = ts.getDecorators(statement) ?? [];
    const matched = decorators.some((dec) =>
      isAngularComponentOrDirectiveDecorator(dec, typeChecker, angularTypes)
    );
    if (matched) return true;
  }
  return false;
}

function isInjectableDecorator(decorator: ts.Decorator): boolean {
  const expr = decorator.expression;
  return (
    ts.isCallExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === 'Injectable'
  );
}

function hasInjectableDecorator(decl: ts.Declaration): boolean {
  if (!ts.canHaveDecorators(decl)) return false;
  return (ts.getDecorators(decl) ?? []).some(isInjectableDecorator);
}

export function isLikelyAngularInjectableSymbol(
  symbol: ts.Symbol | undefined
): boolean {
  if (!symbol) return false;

  try {
    const name = symbol.getName();
    if (INJECTABLE_SYMBOL_SUFFIXES.some((suffix) => name.endsWith(suffix))) {
      return true;
    }
    const decl = symbol.getDeclarations()?.[0];
    return decl ? hasInjectableDecorator(decl) : false;
  } catch {
    return false;
  }
}

function hasDeclarationPathMarker(
  symbol: ts.Symbol | undefined,
  marker: string
): boolean {
  const declarations = symbol?.getDeclarations();
  if (!declarations) return false;
  return declarations.some((decl) =>
    decl.getSourceFile().fileName.replace(/\\/g, '/').includes(marker)
  );
}

export function isTypeScriptLibSymbol(symbol: ts.Symbol | undefined): boolean {
  return hasDeclarationPathMarker(symbol, TS_LIB_PATH_MARKER);
}

export function isDomLibSymbol(symbol: ts.Symbol | undefined): boolean {
  return hasDeclarationPathMarker(symbol, TS_DOM_LIB_PATH_MARKER);
}

export function ensureRuleSourceFile(
  context: RuleContext
): ts.SourceFile | undefined {
  type Mutable = RuleContext & { sourceFile?: ts.SourceFile };
  const mutable = context as Mutable;
  if (mutable.sourceFile) return mutable.sourceFile;
  if (!context.fileContent) return undefined;

  mutable.sourceFile = ts.createSourceFile(
    context.filePath,
    context.fileContent,
    ts.ScriptTarget.Latest,
    true
  );
  return mutable.sourceFile;
}

export function getTsSymbolAtNode(
  oxcNode: AstNode | null | undefined,
  context: RuleContext
): ts.Symbol | undefined {
  if (!oxcNode || !context.typeChecker) return undefined;
  return getTsSymbolAtOxcNode(
    oxcNode,
    ensureRuleSourceFile(context),
    context.typeChecker
  );
}

export function isAngularComponentOrDirectiveFile(
  context: RuleContext
): boolean {
  return isAngularComponentOrDirectiveSource(
    ensureRuleSourceFile(context),
    context.typeChecker,
    context.angularTypes
  );
}

function isZeroArgUnsubscribeCall(node: ts.Node): boolean {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === 'unsubscribe' &&
    node.arguments.length === 0
  );
}

function containsZeroArgUnsubscribeCall(root: ts.Node): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (isZeroArgUnsubscribeCall(node)) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

function isNgOnDestroyWithBody(
  member: ts.ClassElement
): member is ts.MethodDeclaration & { readonly body: ts.Block } {
  return (
    ts.isMethodDeclaration(member) &&
    member.body !== undefined &&
    ts.isIdentifier(member.name) &&
    member.name.text === 'ngOnDestroy'
  );
}

function hasUnsubscribeInNgOnDestroy(classDecl: ts.ClassDeclaration): boolean {
  return classDecl.members.some(
    (member) =>
      isNgOnDestroyWithBody(member) &&
      containsZeroArgUnsubscribeCall(member.body)
  );
}

export function hasManualTeardownInSourceFile(
  sourceFile: ts.SourceFile | undefined
): boolean {
  if (!sourceFile) return false;
  return sourceFile.statements.some(
    (stmt) => ts.isClassDeclaration(stmt) && hasUnsubscribeInNgOnDestroy(stmt)
  );
}
