/**
 * @fileoverview Angular NgModule, standalone component, and class-to-file map builders.
 */
import ts from 'typescript';
import type { NgModuleInfo } from '../../../core/index.js';

interface NgModuleScanState {
  readonly ngModuleMap: Map<string, NgModuleInfo>;
  readonly standaloneComponents: Set<string>;
}

function buildNgModuleInfo(
  fileName: string,
  arg: ts.ObjectLiteralExpression,
  isStandalone: boolean
): NgModuleInfo {
  return {
    filePath: fileName,
    declarations: isStandalone
      ? new Set<string>()
      : new Set(extractArrayElements(arg, 'declarations')),
    imports: new Set(extractArrayElements(arg, 'imports')),
    exports: isStandalone
      ? new Set<string>()
      : new Set(extractArrayElements(arg, 'exports')),
    providers: new Set(extractArrayElements(arg, 'providers')),
    isStandalone,
  };
}

function recordDecoratorInfo(
  state: NgModuleScanState,
  fileName: string,
  info: { readonly name: string; readonly arg: ts.ObjectLiteralExpression | undefined }
): boolean {
  if (info.name === 'NgModule') {
    if (info.arg) state.ngModuleMap.set(fileName, buildNgModuleInfo(fileName, info.arg, false));
    return true;
  }

  if (info.name === 'Component') {
    if (info.arg && extractBoolProp(info.arg, 'standalone')) {
      state.standaloneComponents.add(fileName);
      state.ngModuleMap.set(fileName, buildNgModuleInfo(fileName, info.arg, true));
    }
    return true;
  }

  if (info.name === 'Directive' || info.name === 'Pipe') {
    if (info.arg && extractBoolProp(info.arg, 'standalone')) {
      state.standaloneComponents.add(fileName);
    }
    return true;
  }

  return false;
}

function scanClassDecorators(
  state: NgModuleScanState,
  fileName: string,
  statement: ts.ClassDeclaration
): void {
  const decorators = ts.canHaveDecorators(statement)
    ? ts.getDecorators(statement)
    : undefined;
  if (!decorators?.length) return;

  for (const decorator of decorators) {
    const info = getDecoratorCallInfo(decorator);
    if (info && recordDecoratorInfo(state, fileName, info)) return;
  }
}

function scanSourceFileDecorators(
  state: NgModuleScanState,
  sourceFile: ts.SourceFile
): void {
  for (const statement of sourceFile.statements) {
    if (ts.isClassDeclaration(statement)) {
      scanClassDecorators(state, sourceFile.fileName, statement);
    }
  }
}

export function buildNgModuleMap(
  program: ts.Program,
  projectFileSet: Set<string>
): {
  ngModuleMap: Map<string, NgModuleInfo>;
  standaloneComponents: Set<string>;
  classToFile: Map<string, string>;
} {
  const state: NgModuleScanState = {
    ngModuleMap: new Map(),
    standaloneComponents: new Set(),
  };
  const classToFile = buildClassToFileMap(program, projectFileSet);

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile || !projectFileSet.has(sourceFile.fileName)) {
      continue;
    }
    scanSourceFileDecorators(state, sourceFile);
  }

  return {
    ngModuleMap: state.ngModuleMap,
    standaloneComponents: state.standaloneComponents,
    classToFile,
  };
}

function isExportedClass(statement: ts.Statement): statement is ts.ClassDeclaration {
  if (!ts.isClassDeclaration(statement) || !statement.name) return false;
  const mods = ts.canHaveModifiers(statement)
    ? ts.getModifiers(statement)
    : undefined;
  return mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;
}

function collectExportedClasses(
  sourceFile: ts.SourceFile,
  map: Map<string, string>
): void {
  for (const statement of sourceFile.statements) {
    if (isExportedClass(statement) && statement.name) {
      map.set(statement.name.text, sourceFile.fileName);
    }
  }
}

function buildClassToFileMap(
  program: ts.Program,
  projectFileSet: Set<string>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile || !projectFileSet.has(sourceFile.fileName)) {
      continue;
    }
    collectExportedClasses(sourceFile, map);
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
