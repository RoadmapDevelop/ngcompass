import ts from 'typescript';
import { type AnyAngularClassNode } from '../../../../languages/index.js';
import { ANGULAR_TYPE_CHECKER_CAPABILITY } from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  childNodes,
  getNodeStart,
  isCalleeNamed,
  isMemberExpressionLike,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import { getClassBody } from '../../../inspection/class-members.js';
import { isDomLibSymbol, resolveSourceFile } from '../../../inspection/type-resolution.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-document-access';
const CANDIDATE_NAMES: ReadonlySet<string> = new Set([
  'document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location',
]);

const CODE_EXAMPLE = `// Before:
ngOnInit() {
  document.title = this.title;
}

// After (inject DOCUMENT):
private doc = inject(DOCUMENT);
ngOnInit() { this.doc.title = this.title; }

// Or (SSR-safe browser-only block):
afterNextRenderEffect = afterNextRender(() => {
  document.title = this.title;
});`;

function isPlatformCall(
  node: AstNode | null | undefined,
  name: string
): boolean {
  return (
    node?.type === 'CallExpression' &&
    Boolean(node.callee) &&
    isCalleeNamed(node.callee!, name)
  );
}

function isNegatedPlatformServer(node: AstNode): boolean {
  if (node.type !== 'UnaryExpression' || node.operator !== '!' || !node.argument) {
    return false;
  }
  return isPlatformCall(unwrapNode(node.argument), 'isPlatformServer');
}

function classifyGuardNode(
  node: AstNode,
  browserGuardVars: ReadonlySet<string>
): 'browser' | 'server' | null {
  if (isPlatformCall(node, 'isPlatformBrowser')) return 'browser';
  if (isPlatformCall(node, 'isPlatformServer')) return 'server';
  if (isNegatedPlatformServer(node)) return 'browser';
  if (node.type === 'Identifier' && browserGuardVars.has(node.name as string)) {
    return 'browser';
  }
  return null;
}

function detectGuardType(
  node: AstNode,
  browserGuardVars: ReadonlySet<string>
): 'browser' | 'server' | null {
  const stack = [node];
  while (stack.length) {
    const current = unwrapNode(stack.pop());
    if (!current) continue;
    const guard = classifyGuardNode(current, browserGuardVars);
    if (guard) return guard;
    for (const child of childNodes(current)) stack.push(child);
  }
  return null;
}

function extractDeclaredGuardVar(node: AstNode): string | null {
  if (node.type !== 'VariableDeclarator' || !node.init) return null;
  if (!isPlatformCall(unwrapNode(node.init as AstNode), 'isPlatformBrowser')) {
    return null;
  }
  const id = (node.id as AstNode | undefined) ?? node.key;
  return id?.type === 'Identifier' && id.name ? (id.name as string) : null;
}

function extractAssignedGuardVar(node: AstNode): string | null {
  if (node.type !== 'AssignmentExpression' || !node.right) return null;
  if (!isPlatformCall(unwrapNode(node.right), 'isPlatformBrowser')) return null;
  const left = unwrapNode(node.left);
  if (!left || !isMemberExpressionLike(left)) return null;
  if (unwrapNode(left.object)?.type !== 'ThisExpression') return null;
  const prop = left.property?.name;
  return typeof prop === 'string' && prop ? prop : null;
}

function collectBrowserGuardVars(classBody: AstNode[]): Set<string> {
  const vars = new Set<string>();
  const stack: AstNode[] = [...classBody];
  while (stack.length) {
    const current = unwrapNode(stack.pop());
    if (!current) continue;
    const varName =
      extractDeclaredGuardVar(current) ?? extractAssignedGuardVar(current);
    if (varName) vars.add(varName);
    for (const child of childNodes(current)) stack.push(child);
  }
  return vars;
}

function getRootIdentifier(node: AstNode): AstNode | null {
  let curr: AstNode | null = node;
  while (curr && isMemberExpressionLike(curr)) curr = unwrapNode(curr.object);
  return curr?.type === 'Identifier' ? curr : null;
}

function findTsIdentifierAtPosition(
  sourceFile: ts.SourceFile,
  position: number
): ts.Identifier | undefined {
  let result: ts.Identifier | undefined;
  const visit = (node: ts.Node): void => {
    if (result) return;
    if (ts.isIdentifier(node) && node.getStart() === position) {
      result = node;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return result;
}

function resolvesToDomGlobal(
  oxcId: AstNode,
  sourceFile: ts.SourceFile,
  typeChecker: ts.TypeChecker
): boolean {
  const tsNode = findTsIdentifierAtPosition(sourceFile, getNodeStart(oxcId));
  if (!tsNode) return false;
  const symbol = typeChecker.getSymbolAtLocation(tsNode);
  const resolved =
    symbol && symbol.flags & ts.SymbolFlags.Alias
      ? typeChecker.getAliasedSymbol(symbol)
      : symbol;
  return isDomLibSymbol(resolved ?? undefined);
}

interface DomAccessFinding {
  readonly name: string;
  readonly start: number;
}

interface DomAccessScanContext {
  readonly sourceFile: ts.SourceFile;
  readonly typeChecker: ts.TypeChecker;
  readonly browserGuardVars: ReadonlySet<string>;
}

function enqueueGuardedIfBranch(
  node: AstNode,
  browserGuardVars: ReadonlySet<string>,
  stack: AstNode[]
): boolean {
  if (node.type !== 'IfStatement' || !node.test) return false;
  const test = unwrapNode(node.test);
  if (!test) return false;
  const guardType = detectGuardType(test, browserGuardVars);
  if (guardType === 'browser') {
    if (node.alternate) stack.push(node.alternate);
    return true;
  }
  if (guardType === 'server') {
    if (node.consequent) stack.push(node.consequent);
    return true;
  }
  return false;
}

function enqueueAfterRenderTrailingArgs(node: AstNode, stack: AstNode[]): boolean {
  if (node.type !== 'CallExpression' || !node.callee) return false;
  const callee = unwrapNode(node.callee);
  const isRenderHook =
    callee !== null &&
    (isCalleeNamed(callee, 'afterNextRender') || isCalleeNamed(callee, 'afterRender'));
  if (!isRenderHook) return false;
  const args = node.arguments ?? [];
  for (let i = 1; i < args.length; i++) stack.push(args[i]!);
  return true;
}

function matchDomGlobalAccess(
  node: AstNode,
  scanCtx: DomAccessScanContext
): DomAccessFinding | null {
  if (!isMemberExpressionLike(node)) return null;
  const root = getRootIdentifier(node);
  const name = root?.name as string | undefined;
  if (!root || !name || !CANDIDATE_NAMES.has(name)) return null;
  if (!resolvesToDomGlobal(root, scanCtx.sourceFile, scanCtx.typeChecker)) return null;
  return { name, start: getNodeStart(root) };
}

function findUnguardedDomAccesses(
  classBody: AstNode[],
  scanCtx: DomAccessScanContext
): DomAccessFinding[] {
  const findings: DomAccessFinding[] = [];
  const reported = new Set<number>();
  const stack: AstNode[] = [...classBody];

  while (stack.length) {
    const current = unwrapNode(stack.pop());
    if (!current) continue;
    if (enqueueGuardedIfBranch(current, scanCtx.browserGuardVars, stack)) continue;
    if (enqueueAfterRenderTrailingArgs(current, stack)) continue;
    const match = matchDomGlobalAccess(current, scanCtx);
    if (match && !reported.has(match.start)) {
      reported.add(match.start);
      findings.push(match);
    }
    for (const child of childNodes(current)) stack.push(child);
  }
  return findings;
}

export const noDocumentAccessRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow unguarded direct browser global (document/window/storage) access in Angular classes.',
    category: 'ssr',
    defaultSeverity: 'warn',
    tags: ['angular', 'ssr', 'platform-safety'],
    presets: ['strict', 'ssr', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'type-aware',
    recommendation:
      'Inject `DOCUMENT` or move browser-only DOM work into `afterNextRender()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);
    let cachedSourceFile: ts.SourceFile | undefined | null = null;

    return {
      streamType: 'AnyAngularClass',
      onNode(streamNode: AnyAngularClassNode): void {
        const classBody = getClassBody(asAstNode(streamNode.node));
        if (classBody.length === 0 || !typeInfo?.typeChecker) return;
        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        if (!cachedSourceFile) return;

        const findings = findUnguardedDomAccesses(classBody, {
          sourceFile: cachedSourceFile,
          typeChecker: typeInfo.typeChecker,
          browserGuardVars: collectBrowserGuardVars(classBody),
        });
        for (const { name, start } of findings) {
          const { line, column } = source.locator.location(start);
          context.report({
            message: `Direct access to \`${name}\` can run during SSR where browser globals do not exist.`,
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        }
      },
    };
  },
});
