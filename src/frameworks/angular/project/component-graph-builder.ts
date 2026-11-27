/**
 * @fileoverview Angular component file cluster and template-to-component map builders.
 */
import * as path from 'node:path';
import ts from 'typescript';
import type { ComponentFiles } from '../../../core/index.js';
import { normalizeTsPath } from './import-graph-builder.js';

const STYLE_EXTENSIONS = ['.scss', '.sass', '.css', '.less'] as const;

export function buildComponentGraph(
  projectFileSet: Set<string>,
  program: ts.Program
): Map<string, ComponentFiles> {
  const graph = new Map<string, ComponentFiles>();

  for (const file of projectFileSet) {
    if (!file.endsWith('.component.ts')) continue;

    const dir = path.dirname(file);
    const base = path.basename(file, '.ts');

    const htmlPath = normalizeTsPath(path.join(dir, base + '.html'));
    let templatePath: string | undefined = projectFileSet.has(htmlPath)
      ? htmlPath
      : undefined;

    const stylePaths: string[] = [];
    for (const ext of STYLE_EXTENSIONS) {
      const stylePath = normalizeTsPath(path.join(dir, base + ext));
      if (projectFileSet.has(stylePath)) stylePaths.push(stylePath);
    }

    if (!templatePath || stylePaths.length === 0) {
      const decoratorPaths = extractDecoratorAssetPaths(
        program,
        file,
        dir,
        projectFileSet
      );
      if (!templatePath && decoratorPaths.templatePath) {
        templatePath = decoratorPaths.templatePath;
      }
      if (stylePaths.length === 0 && decoratorPaths.stylePaths.length > 0) {
        stylePaths.push(...decoratorPaths.stylePaths);
      }
    }

    const specCandidate = normalizeTsPath(path.join(dir, base + '.spec.ts'));
    const specPath = projectFileSet.has(specCandidate)
      ? specCandidate
      : undefined;

    graph.set(file, { tsPath: file, templatePath, stylePaths, specPath });
  }

  return graph;
}

export function buildTemplateToComponentMap(
  componentGraph: ReadonlyMap<string, ComponentFiles>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const [tsPath, cluster] of componentGraph) {
    if (cluster.templatePath) {
      map.set(cluster.templatePath, tsPath);
    }
  }
  return map;
}

function extractDecoratorAssetPaths(
  program: ts.Program,
  componentFile: string,
  dir: string,
  projectFileSet: Set<string>
): { templatePath: string | undefined; stylePaths: string[] } {
  const sourceFile = program.getSourceFile(componentFile);
  if (!sourceFile) return { templatePath: undefined, stylePaths: [] };

  const componentArg = findComponentDecoratorArg(sourceFile);
  if (!componentArg) return { templatePath: undefined, stylePaths: [] };

  let templatePath: string | undefined;
  const stylePaths: string[] = [];

  for (const prop of componentArg.properties) {
    if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) continue;

    const name = prop.name.text;
    if (name === 'templateUrl') {
      const literal = getStringLiteralValue(prop.initializer);
      if (literal) {
        const resolved = normalizeTsPath(path.resolve(dir, literal));
        if (projectFileSet.has(resolved)) templatePath = resolved;
      }
      continue;
    }

    if (name === 'styleUrl') {
      const literal = getStringLiteralValue(prop.initializer);
      if (literal) {
        const resolved = normalizeTsPath(path.resolve(dir, literal));
        if (projectFileSet.has(resolved)) stylePaths.push(resolved);
      }
      continue;
    }

    if (name === 'styleUrls' && ts.isArrayLiteralExpression(prop.initializer)) {
      for (const element of prop.initializer.elements) {
        const literal = getStringLiteralValue(element);
        if (!literal) continue;
        const resolved = normalizeTsPath(path.resolve(dir, literal));
        if (projectFileSet.has(resolved)) stylePaths.push(resolved);
      }
    }
  }

  return { templatePath, stylePaths };
}

function findComponentDecoratorArg(
  sourceFile: ts.SourceFile
): ts.ObjectLiteralExpression | undefined {
  for (const stmt of sourceFile.statements) {
    if (!ts.isClassDeclaration(stmt)) continue;
    const decorators = ts.canHaveDecorators(stmt)
      ? ts.getDecorators(stmt)
      : undefined;
    if (!decorators) continue;

    for (const decorator of decorators) {
      const expr = decorator.expression;
      if (!ts.isCallExpression(expr)) continue;
      if (
        !ts.isIdentifier(expr.expression) ||
        expr.expression.text !== 'Component'
      ) {
        continue;
      }
      const arg = expr.arguments[0];
      if (arg && ts.isObjectLiteralExpression(arg)) return arg;
    }
  }
  return undefined;
}

function getStringLiteralValue(node: ts.Expression): string | undefined {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return undefined;
}
