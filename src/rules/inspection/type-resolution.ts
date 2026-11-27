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
  'Service',
  'Facade',
  'Store',
  'Client',
  'Repository',
  'Adapter',
  'Controller',
  'Provider',
  'Registry',
  'Logger',
  'Router',
  'Injector',
  'Handler',
  'Interceptor',
  'Guard',
  'Resolver',
  'Validator',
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

    const decorators = ts.getDecorators(statement);
    if (!decorators) continue;

    for (const dec of decorators) {
      const expr = ts.isCallExpression(dec.expression)
        ? dec.expression.expression
        : dec.expression;
      if (!ts.isIdentifier(expr)) continue;
      if (expr.text !== 'Component' && expr.text !== 'Directive') continue;

      const symbol = typeChecker.getSymbolAtLocation(expr);
      const resolved =
        symbol && symbol.flags & ts.SymbolFlags.Alias
          ? typeChecker.getAliasedSymbol(symbol)
          : symbol;
      if (angularTypes.isFromAngularCore(resolved)) return true;
    }
  }
  return false;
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

    const decls = symbol.getDeclarations();
    if (!decls || decls.length === 0) return false;

    const decl = decls[0]!;
    if (!ts.canHaveDecorators(decl)) return false;

    const decorators = ts.getDecorators(decl) ?? [];
    for (const dec of decorators) {
      const expr = dec.expression;
      if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) {
        if (expr.expression.text === 'Injectable') return true;
      }
    }

    return false;
  } catch {
    return false;
  }
}

export function isTypeScriptLibSymbol(symbol: ts.Symbol | undefined): boolean {
  if (!symbol) return false;
  const declarations = symbol.getDeclarations();
  if (!declarations) return false;
  for (const decl of declarations) {
    const file = decl.getSourceFile().fileName.replace(/\\/g, '/');
    if (file.includes(TS_LIB_PATH_MARKER)) return true;
  }
  return false;
}

export function isDomLibSymbol(symbol: ts.Symbol | undefined): boolean {
  if (!symbol) return false;
  const declarations = symbol.getDeclarations();
  if (!declarations) return false;
  for (const decl of declarations) {
    const file = decl.getSourceFile().fileName.replace(/\\/g, '/');
    if (file.includes(TS_DOM_LIB_PATH_MARKER)) return true;
  }
  return false;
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

export function hasManualTeardownInSourceFile(
  sourceFile: ts.SourceFile | undefined
): boolean {
  if (!sourceFile) return false;

  for (const statement of sourceFile.statements) {
    if (!ts.isClassDeclaration(statement)) continue;
    for (const member of statement.members) {
      if (!ts.isMethodDeclaration(member)) continue;
      if (
        !member.name ||
        !ts.isIdentifier(member.name) ||
        member.name.text !== 'ngOnDestroy'
      ) {
        continue;
      }
      if (!member.body) continue;

      let found = false;
      const visit = (node: ts.Node): void => {
        if (found) return;
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === 'unsubscribe' &&
          node.arguments.length === 0
        ) {
          found = true;
          return;
        }
        ts.forEachChild(node, visit);
      };
      visit(member.body);
      if (found) return true;
    }
  }
  return false;
}
