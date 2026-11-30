/**
 * @fileoverview Pure TypeScript AST scanner for Function Anatomy CI gates (FNA-01 / FNA-02).
 * Measures physical length, parameter count, control-flow nesting depth,
 * cyclomatic complexity, and explicit return types on exported functions.
 */
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import {
  collectProductionSourceFiles,
  resolveModuleName,
  type SourceFileRecord,
} from './source-scanner.js';

export const ANATOMY_THRESHOLDS = {
  maxLength: 40,
  reviewLength: 30,
  maxParams: 3,
  maxNesting: 2,
  maxComplexity: 10,
} as const;

export interface FunctionMetrics {
  readonly file: string;
  readonly module: string;
  readonly id: string;
  readonly line: number;
  readonly length: number;
  readonly params: number;
  readonly nesting: number;
  readonly complexity: number;
  readonly missingExportedReturnType: boolean;
}

export interface ModuleAnatomySummary {
  readonly module: string;
  readonly files: number;
  readonly functions: number;
  readonly over30: number;
  readonly over40: number;
  readonly over3Params: number;
  readonly over2Nesting: number;
  readonly over10Complexity: number;
  readonly missingExportedReturnType: number;
  readonly violations: number;
  readonly maxLength: number;
}

type BlockFunctionNode =
  | ts.FunctionDeclaration
  | ts.MethodDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration
  | ts.ConstructorDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction;

const BLOCK_FUNCTION_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.MethodDeclaration,
  ts.SyntaxKind.GetAccessor,
  ts.SyntaxKind.SetAccessor,
  ts.SyntaxKind.Constructor,
  ts.SyntaxKind.FunctionExpression,
]);

const NESTING_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.SwitchStatement,
  ts.SyntaxKind.TryStatement,
]);

const COMPLEXITY_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.CaseClause,
  ts.SyntaxKind.CatchClause,
  ts.SyntaxKind.ConditionalExpression,
]);

const DECISION_BINARY_OPS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

function isBlockFunction(node: ts.Node): node is BlockFunctionNode {
  if (BLOCK_FUNCTION_KINDS.has(node.kind)) {
    return (node as ts.FunctionLikeDeclarationBase).body !== undefined;
  }
  return ts.isArrowFunction(node) && ts.isBlock(node.body);
}

function isElseIfBranch(node: ts.Node): boolean {
  return (
    ts.isIfStatement(node) &&
    node.parent !== undefined &&
    ts.isIfStatement(node.parent) &&
    node.parent.elseStatement === node
  );
}

function isComplexityDecision(node: ts.Node): boolean {
  if (COMPLEXITY_KINDS.has(node.kind)) return true;
  return (
    ts.isBinaryExpression(node) &&
    DECISION_BINARY_OPS.has(node.operatorToken.kind)
  );
}

function countNonThisParameters(node: BlockFunctionNode): number {
  let count = 0;
  for (const param of node.parameters) {
    const isThisParam =
      ts.isIdentifier(param.name) && param.name.text === 'this';
    if (!isThisParam) count++;
  }
  return count;
}

function hasExportModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  const modifiers = ts.getModifiers(node);
  return (
    modifiers?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword) ?? false
  );
}

function isExportedFunctionWithoutReturnType(node: BlockFunctionNode): boolean {
  if (node.type !== undefined) return false;
  if (ts.isFunctionDeclaration(node)) return hasExportModifier(node);
  if (!ts.isArrowFunction(node) && !ts.isFunctionExpression(node)) return false;

  const varDecl = node.parent;
  if (!varDecl || !ts.isVariableDeclaration(varDecl) || varDecl.type) {
    return false;
  }
  const varStmt = varDecl.parent?.parent;
  return varStmt !== undefined && hasExportModifier(varStmt);
}

function resolveCallbackName(call: ts.CallExpression): string {
  if (ts.isPropertyAccessExpression(call.expression)) {
    return `${call.expression.name.text}()`;
  }
  if (ts.isIdentifier(call.expression)) {
    return `${call.expression.text}()`;
  }
  return '<anon>';
}

function resolveParentAssignedName(parent: ts.Node): string {
  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (ts.isPropertyAssignment(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (ts.isCallExpression(parent)) return resolveCallbackName(parent);
  return '<anon>';
}

function resolveBaseFunctionName(node: BlockFunctionNode): string {
  if (ts.isConstructorDeclaration(node)) return 'constructor';
  if ('name' in node && node.name && ts.isIdentifier(node.name)) {
    return node.name.text;
  }
  return node.parent ? resolveParentAssignedName(node.parent) : '<anon>';
}

function measureNestingAndComplexity(body: ts.Block): {
  readonly nesting: number;
  readonly complexity: number;
} {
  let maxNesting = 0;
  let complexity = 1;

  const visit = (node: ts.Node, depth: number): void => {
    if (isBlockFunction(node)) return;
    const increment = NESTING_KINDS.has(node.kind) && !isElseIfBranch(node) ? 1 : 0;
    const nextDepth = depth + increment;
    if (nextDepth > maxNesting) maxNesting = nextDepth;
    if (isComplexityDecision(node)) complexity++;
    ts.forEachChild(node, (child) => visit(child, nextDepth));
  };

  ts.forEachChild(body, (child) => visit(child, 0));
  return { nesting: maxNesting, complexity };
}

function buildUniqueId(
  scopePrefix: string,
  baseName: string,
  siblings: Map<string, number>
): string {
  const qualified = scopePrefix ? `${scopePrefix} > ${baseName}` : baseName;
  const count = (siblings.get(qualified) ?? 0) + 1;
  siblings.set(qualified, count);
  return count === 1 ? qualified : `${qualified}#${count}`;
}

interface FileScanContext {
  readonly sourceFile: ts.SourceFile;
  readonly relativePath: string;
  readonly moduleName: string;
  readonly siblingCounts: Map<string, number>;
  readonly results: FunctionMetrics[];
}

function measureFunctionNode(
  ctx: FileScanContext,
  node: BlockFunctionNode,
  scopePrefix: string
): string {
  const id = buildUniqueId(
    scopePrefix,
    resolveBaseFunctionName(node),
    ctx.siblingCounts
  );
  const startLine = ctx.sourceFile.getLineAndCharacterOfPosition(
    node.getStart(ctx.sourceFile)
  ).line;
  const endLine = ctx.sourceFile.getLineAndCharacterOfPosition(
    node.getEnd()
  ).line;
  const { nesting, complexity } = measureNestingAndComplexity(
    node.body as ts.Block
  );

  ctx.results.push({
    file: ctx.relativePath,
    module: ctx.moduleName,
    id,
    line: startLine + 1,
    length: endLine - startLine + 1,
    params: countNonThisParameters(node),
    nesting,
    complexity,
    missingExportedReturnType: isExportedFunctionWithoutReturnType(node),
  });
  return id;
}

function walkScope(
  ctx: FileScanContext,
  node: ts.Node,
  scopePrefix: string
): void {
  if (ts.isClassDeclaration(node) && node.name) {
    const classPrefix = scopePrefix
      ? `${scopePrefix} > ${node.name.text}`
      : node.name.text;
    ts.forEachChild(node, (child) => walkScope(ctx, child, classPrefix));
    return;
  }

  if (!isBlockFunction(node) || !node.body || !ts.isBlock(node.body)) {
    ts.forEachChild(node, (child) => walkScope(ctx, child, scopePrefix));
    return;
  }

  const id = measureFunctionNode(ctx, node, scopePrefix);
  ts.forEachChild(node.body, (child) => walkScope(ctx, child, id));
}

export function scanSourceTextForAnatomy(
  relativePath: string,
  sourceText: string
): readonly FunctionMetrics[] {
  const ctx: FileScanContext = {
    sourceFile: ts.createSourceFile(
      relativePath,
      sourceText,
      ts.ScriptTarget.Latest,
      true
    ),
    relativePath,
    moduleName: resolveModuleName(relativePath),
    siblingCounts: new Map<string, number>(),
    results: [],
  };
  ts.forEachChild(ctx.sourceFile, (child) => walkScope(ctx, child, ''));
  return ctx.results;
}

export function isAnatomyViolation(metrics: FunctionMetrics): boolean {
  return (
    metrics.length > ANATOMY_THRESHOLDS.maxLength ||
    metrics.params > ANATOMY_THRESHOLDS.maxParams ||
    metrics.nesting > ANATOMY_THRESHOLDS.maxNesting ||
    metrics.complexity > ANATOMY_THRESHOLDS.maxComplexity ||
    metrics.missingExportedReturnType
  );
}

export function scanProductionFunctionAnatomy(
  sourceFiles: readonly SourceFileRecord[] = collectProductionSourceFiles()
): readonly FunctionMetrics[] {
  const allMetrics: FunctionMetrics[] = [];
  for (const file of sourceFiles) {
    const content = readFileSync(file.absolutePath, 'utf8');
    allMetrics.push(...scanSourceTextForAnatomy(file.relativePath, content));
  }
  return allMetrics;
}

export function summarizeByModule(
  metrics: readonly FunctionMetrics[],
  sourceFiles: readonly SourceFileRecord[]
): readonly ModuleAnatomySummary[] {
  const fileCountByModule = new Map<string, number>();
  for (const file of sourceFiles) {
    const mod = resolveModuleName(file.relativePath);
    fileCountByModule.set(mod, (fileCountByModule.get(mod) ?? 0) + 1);
  }

  const byModule = new Map<string, FunctionMetrics[]>();
  for (const entry of metrics) {
    const bucket = byModule.get(entry.module) ?? [];
    bucket.push(entry);
    byModule.set(entry.module, bucket);
  }

  return Array.from(fileCountByModule.keys())
    .sort()
    .map((mod) =>
      buildModuleSummary(mod, fileCountByModule.get(mod) ?? 0, byModule.get(mod) ?? [])
    );
}

function buildModuleSummary(
  moduleName: string,
  fileCount: number,
  entries: readonly FunctionMetrics[]
): ModuleAnatomySummary {
  let over30 = 0, over40 = 0, over3Params = 0, over2Nesting = 0;
  let over10Complexity = 0, missingExportedReturnType = 0, violations = 0, maxLength = 0;

  for (const entry of entries) {
    if (entry.length > ANATOMY_THRESHOLDS.reviewLength) over30++;
    if (entry.length > ANATOMY_THRESHOLDS.maxLength) over40++;
    if (entry.params > ANATOMY_THRESHOLDS.maxParams) over3Params++;
    if (entry.nesting > ANATOMY_THRESHOLDS.maxNesting) over2Nesting++;
    if (entry.complexity > ANATOMY_THRESHOLDS.maxComplexity) over10Complexity++;
    if (entry.missingExportedReturnType) missingExportedReturnType++;
    if (isAnatomyViolation(entry)) violations++;
    if (entry.length > maxLength) maxLength = entry.length;
  }

  return {
    module: moduleName,
    files: fileCount,
    functions: entries.length,
    over30,
    over40,
    over3Params,
    over2Nesting,
    over10Complexity,
    missingExportedReturnType,
    violations,
    maxLength,
  };
}
