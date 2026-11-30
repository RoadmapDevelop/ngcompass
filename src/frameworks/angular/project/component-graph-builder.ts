/**
 * @fileoverview Angular component file cluster and template-to-component map builders.
 */
import * as path from 'node:path';
import ts from 'typescript';
import type { ComponentFiles } from '../../../core/index.js';
import { normalizeTsPath } from './import-graph-builder.js';

const STYLE_EXTENSIONS = ['.scss', '.sass', '.css', '.less'] as const;

function findSiblingStylePaths(
  dir: string,
  base: string,
  projectFileSet: ReadonlySet<string>
): string[] {
  const stylePaths: string[] = [];
  for (const ext of STYLE_EXTENSIONS) {
    const stylePath = normalizeTsPath(path.join(dir, base + ext));
    if (projectFileSet.has(stylePath)) stylePaths.push(stylePath);
  }
  return stylePaths;
}

function buildComponentCluster(
  file: string,
  projectFileSet: ReadonlySet<string>,
  program: ts.Program
): ComponentFiles {
  const dir = path.dirname(file);
  const base = path.basename(file, '.ts');
  const htmlPath = normalizeTsPath(path.join(dir, `${base}.html`));
  let templatePath = projectFileSet.has(htmlPath) ? htmlPath : undefined;
  const stylePaths = findSiblingStylePaths(dir, base, projectFileSet);

  if (!templatePath || stylePaths.length === 0) {
    const decoratorPaths = extractDecoratorAssetPaths({
      program,
      componentFile: file,
      dir,
      projectFileSet,
    });
    if (!templatePath && decoratorPaths.templatePath) {
      templatePath = decoratorPaths.templatePath;
    }
    if (stylePaths.length === 0 && decoratorPaths.stylePaths.length > 0) {
      stylePaths.push(...decoratorPaths.stylePaths);
    }
  }

  const specCandidate = normalizeTsPath(path.join(dir, `${base}.spec.ts`));
  const specPath = projectFileSet.has(specCandidate)
    ? specCandidate
    : undefined;
  return { tsPath: file, templatePath, stylePaths, specPath };
}

export function buildComponentGraph(
  projectFileSet: Set<string>,
  program: ts.Program
): Map<string, ComponentFiles> {
  const graph = new Map<string, ComponentFiles>();
  for (const file of projectFileSet) {
    if (!file.endsWith('.component.ts')) continue;
    graph.set(file, buildComponentCluster(file, projectFileSet, program));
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

interface DecoratorAssetLookup {
  readonly program: ts.Program;
  readonly componentFile: string;
  readonly dir: string;
  readonly projectFileSet: ReadonlySet<string>;
}

function resolveProjectAsset(
  dir: string,
  expr: ts.Expression,
  projectFileSet: ReadonlySet<string>
): string | undefined {
  const literal = getStringLiteralValue(expr);
  if (!literal) return undefined;
  const resolved = normalizeTsPath(path.resolve(dir, literal));
  return projectFileSet.has(resolved) ? resolved : undefined;
}

function collectStyleUrls(
  initializer: ts.Expression,
  dir: string,
  projectFileSet: ReadonlySet<string>
): string[] {
  if (!ts.isArrayLiteralExpression(initializer)) return [];
  const results: string[] = [];
  for (const element of initializer.elements) {
    const resolved = resolveProjectAsset(dir, element, projectFileSet);
    if (resolved) results.push(resolved);
  }
  return results;
}

function applyDecoratorAssetProperty(
  prop: ts.ObjectLiteralElementLike,
  lookup: DecoratorAssetLookup,
  acc: { templatePath: string | undefined; readonly stylePaths: string[] }
): void {
  if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) return;
  const name = prop.name.text;
  if (name === 'templateUrl') {
    acc.templatePath =
      resolveProjectAsset(lookup.dir, prop.initializer, lookup.projectFileSet) ??
      acc.templatePath;
  } else if (name === 'styleUrl') {
    const resolved = resolveProjectAsset(
      lookup.dir,
      prop.initializer,
      lookup.projectFileSet
    );
    if (resolved) acc.stylePaths.push(resolved);
  } else if (name === 'styleUrls') {
    acc.stylePaths.push(
      ...collectStyleUrls(prop.initializer, lookup.dir, lookup.projectFileSet)
    );
  }
}

function extractDecoratorAssetPaths(lookup: DecoratorAssetLookup): {
  templatePath: string | undefined;
  stylePaths: string[];
} {
  const sourceFile = lookup.program.getSourceFile(lookup.componentFile);
  const componentArg = sourceFile
    ? findComponentDecoratorArg(sourceFile)
    : undefined;
  if (!componentArg) return { templatePath: undefined, stylePaths: [] };

  const acc: { templatePath: string | undefined; stylePaths: string[] } = {
    templatePath: undefined,
    stylePaths: [],
  };
  for (const prop of componentArg.properties) {
    applyDecoratorAssetProperty(prop, lookup, acc);
  }
  return acc;
}

function getComponentDecoratorArgFromClass(
  stmt: ts.ClassDeclaration
): ts.ObjectLiteralExpression | undefined {
  const decorators = ts.canHaveDecorators(stmt)
    ? ts.getDecorators(stmt)
    : undefined;
  if (!decorators) return undefined;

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
  return undefined;
}

function findComponentDecoratorArg(
  sourceFile: ts.SourceFile
): ts.ObjectLiteralExpression | undefined {
  for (const stmt of sourceFile.statements) {
    if (!ts.isClassDeclaration(stmt)) continue;
    const arg = getComponentDecoratorArgFromClass(stmt);
    if (arg) return arg;
  }
  return undefined;
}

function getStringLiteralValue(node: ts.Expression): string | undefined {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return undefined;
}
