import ts from 'typescript';
import {
  type AnyAngularClassNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_TYPE_CHECKER_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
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
import {
  isDomLibSymbol,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-document-access';

const CANDIDATE_NAMES: ReadonlySet<string> = new Set([
  'document',
  'window',
  'localStorage',
  'sessionStorage',
  'navigator',
  'location',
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

function detectGuardType(
  node: AstNode,
  browserGuardVars: ReadonlySet<string>
): 'browser' | 'server' | null {
  const stack = [node];
  while (stack.length) {
    const n = unwrapNode(stack.pop());
    if (!n) continue;

    if (n.type === 'CallExpression' && n.callee) {
      if (isCalleeNamed(n.callee, 'isPlatformBrowser')) return 'browser';
      if (isCalleeNamed(n.callee, 'isPlatformServer')) return 'server';
    }
    if (n.type === 'UnaryExpression' && n.operator === '!' && n.argument) {
      const arg = unwrapNode(n.argument);
      if (
        arg?.type === 'CallExpression' &&
        arg.callee &&
        isCalleeNamed(arg.callee, 'isPlatformServer')
      ) {
        return 'browser';
      }
    }
    if (n.type === 'Identifier' && browserGuardVars.has(n.name as string)) {
      return 'browser';
    }
    for (const child of childNodes(n)) stack.push(child);
  }
  return null;
}

function collectBrowserGuardVars(classBody: AstNode[]): Set<string> {
  const vars = new Set<string>();
  const stack: AstNode[] = [...classBody];
  while (stack.length) {
    const n = unwrapNode(stack.pop());
    if (!n) continue;
    if (n.type === 'VariableDeclarator' && n.init) {
      const init = unwrapNode(n.init as AstNode);
      if (
        init?.type === 'CallExpression' &&
        init.callee &&
        isCalleeNamed(init.callee, 'isPlatformBrowser')
      ) {
        const id = (n.id as AstNode | undefined) ?? n.key;
        if (id?.type === 'Identifier' && id.name) vars.add(id.name);
      }
    }
    if (n.type === 'AssignmentExpression' && n.right) {
      const right = unwrapNode(n.right);
      if (
        right?.type === 'CallExpression' &&
        right.callee &&
        isCalleeNamed(right.callee, 'isPlatformBrowser')
      ) {
        const left = unwrapNode(n.left);
        if (
          left &&
          isMemberExpressionLike(left) &&
          unwrapNode(left.object)?.type === 'ThisExpression'
        ) {
          const prop = left.property?.name;
          if (typeof prop === 'string' && prop) vars.add(prop);
        }
      }
    }
    for (const child of childNodes(n)) stack.push(child);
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
        if (classBody.length === 0) return;
        if (!typeInfo?.typeChecker) return;

        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        if (!cachedSourceFile) return;

        const browserGuardVars = collectBrowserGuardVars(classBody);
        const reported = new Set<number>();
        const stack: AstNode[] = [...classBody];

        while (stack.length) {
          const n = unwrapNode(stack.pop());
          if (!n) continue;

          if (n.type === 'IfStatement' && n.test) {
            const test = unwrapNode(n.test);
            if (test) {
              const guardType = detectGuardType(test, browserGuardVars);
              if (guardType === 'browser') {
                if (n.alternate) stack.push(n.alternate);
                continue;
              }
              if (guardType === 'server') {
                if (n.consequent) stack.push(n.consequent);
                continue;
              }
            }
          }

          if (n.type === 'CallExpression' && n.callee) {
            const callee = unwrapNode(n.callee);
            if (
              callee &&
              (isCalleeNamed(callee, 'afterNextRender') ||
                isCalleeNamed(callee, 'afterRender'))
            ) {
              const args = n.arguments ?? [];
              for (let i = 1; i < args.length; i++) stack.push(args[i]!);
              continue;
            }
          }

          if (isMemberExpressionLike(n)) {
            const root = getRootIdentifier(n);
            const rootName = root?.name as string | undefined;
            if (
              root &&
              rootName &&
              CANDIDATE_NAMES.has(rootName) &&
              resolvesToDomGlobal(root, cachedSourceFile, typeInfo.typeChecker)
            ) {
              const start = getNodeStart(root);
              if (!reported.has(start)) {
                reported.add(start);
                const { line, column } = source.locator.location(start);
                context.report({
                  message: `Direct access to \`${rootName}\` can run during SSR where browser globals do not exist.`,
                  location: { file: context.filePath, line, column },
                  severity: 'error',
                });
              }
            }
          }
          for (const child of childNodes(n)) stack.push(child);
        }
      },
    };
  },
});
