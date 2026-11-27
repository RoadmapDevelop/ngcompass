/**
 * @fileoverview Angular NgModule, standalone component, and class-to-file map builders.
 */
import ts from 'typescript';
import type { NgModuleInfo } from '../../../core/index.js';

export function buildNgModuleMap(
  program: ts.Program,
  projectFileSet: Set<string>
): {
  ngModuleMap: Map<string, NgModuleInfo>;
  standaloneComponents: Set<string>;
  classToFile: Map<string, string>;
} {
  const ngModuleMap = new Map<string, NgModuleInfo>();
  const standaloneComponents = new Set<string>();
  const classToFile = buildClassToFileMap(program, projectFileSet);

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!projectFileSet.has(sourceFile.fileName)) continue;

    for (const statement of sourceFile.statements) {
      if (!ts.isClassDeclaration(statement)) continue;

      const decorators = ts.canHaveDecorators(statement)
        ? ts.getDecorators(statement)
        : undefined;
      if (!decorators?.length) continue;

      for (const decorator of decorators) {
        const info = getDecoratorCallInfo(decorator);
        if (!info) continue;

        const { name, arg } = info;

        if (name === 'NgModule') {
          if (arg) {
            ngModuleMap.set(sourceFile.fileName, {
              filePath: sourceFile.fileName,
              declarations: new Set(extractArrayElements(arg, 'declarations')),
              imports: new Set(extractArrayElements(arg, 'imports')),
              exports: new Set(extractArrayElements(arg, 'exports')),
              providers: new Set(extractArrayElements(arg, 'providers')),
              isStandalone: false,
            });
          }
          break;
        }

        if (name === 'Component') {
          const isStandalone = arg ? extractBoolProp(arg, 'standalone') : false;
          if (isStandalone) {
            standaloneComponents.add(sourceFile.fileName);
            ngModuleMap.set(sourceFile.fileName, {
              filePath: sourceFile.fileName,
              declarations: new Set<string>(),
              imports: new Set(arg ? extractArrayElements(arg, 'imports') : []),
              exports: new Set<string>(),
              providers: new Set(
                arg ? extractArrayElements(arg, 'providers') : []
              ),
              isStandalone: true,
            });
          }
          break;
        }

        if (name === 'Directive' || name === 'Pipe') {
          if (arg && extractBoolProp(arg, 'standalone')) {
            standaloneComponents.add(sourceFile.fileName);
          }
          break;
        }
      }
    }
  }

  return { ngModuleMap, standaloneComponents, classToFile };
}

function buildClassToFileMap(
  program: ts.Program,
  projectFileSet: Set<string>
): Map<string, string> {
  const map = new Map<string, string>();

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!projectFileSet.has(sourceFile.fileName)) continue;

    for (const statement of sourceFile.statements) {
      if (!ts.isClassDeclaration(statement) || !statement.name) continue;

      const mods = ts.canHaveModifiers(statement)
        ? ts.getModifiers(statement)
        : undefined;
      const isExported = mods?.some(
        (m) => m.kind === ts.SyntaxKind.ExportKeyword
      );
      if (!isExported) continue;

      map.set(statement.name.text, sourceFile.fileName);
    }
  }

  return map;
}

function getDecoratorCallInfo(
  decorator: ts.Decorator
): { name: string; arg: ts.ObjectLiteralExpression | undefined } | undefined {
  const expr = decorator.expression;
  if (!ts.isCallExpression(expr)) return undefined;

  const callee = expr.expression;
  if (!ts.isIdentifier(callee)) return undefined;

  const firstArg = expr.arguments[0];
  const arg =
    firstArg && ts.isObjectLiteralExpression(firstArg) ? firstArg : undefined;

  return { name: callee.text, arg };
}

function extractArrayElements(
  arg: ts.ObjectLiteralExpression,
  propName: string
): string[] {
  for (const prop of arg.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    if (!ts.isIdentifier(prop.name) || prop.name.text !== propName) continue;

    const init = prop.initializer;
    if (!ts.isArrayLiteralExpression(init)) return [];

    const names: string[] = [];
    for (const el of init.elements) {
      names.push(...extractClassNameFromExpression(el));
    }
    return names;
  }
  return [];
}

function extractClassNameFromExpression(node: ts.Expression): string[] {
  if (ts.isIdentifier(node)) return [node.text];
  if (ts.isPropertyAccessExpression(node)) {
    return extractClassNameFromExpression(node.expression);
  }
  if (ts.isCallExpression(node)) {
    return extractClassNameFromExpression(node.expression);
  }
  return [];
}

function extractBoolProp(
  arg: ts.ObjectLiteralExpression,
  propName: string
): boolean {
  for (const prop of arg.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    if (!ts.isIdentifier(prop.name) || prop.name.text !== propName) continue;
    return prop.initializer.kind === ts.SyntaxKind.TrueKeyword;
  }
  return false;
}
