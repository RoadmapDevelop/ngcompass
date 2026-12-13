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
  findTsClassAtOxcNode,
  isDomLibSymbol,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import { asAstNode } from '../../../inspection/ast-navigation.js';

const RULE_ID = 'prefer-after-render-over-after-view-init';
const LIFECYCLE_HOOKS: ReadonlySet<string> = new Set([
  'ngAfterViewInit',
  'ngAfterContentInit',
]);

const CODE_EXAMPLE = `// Before:
ngAfterViewInit() {
  this.el.nativeElement.focus();
}

// After:
constructor() {
  afterNextRender(() => {
    this.el.nativeElement.focus();
  });
}`;

function typeOriginatesInDom(type: ts.Type): boolean {
  const symbol = type.aliasSymbol ?? type.symbol;
  return symbol ? isDomLibSymbol(symbol) : false;
}

function isPropertyName(id: ts.Identifier): boolean {
  const parent = id.parent;
  if (!parent) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === id) return true;
  if (ts.isQualifiedName(parent) && parent.right === id) return true;
  return false;
}

function isDomIdentifier(
  node: ts.Identifier,
  typeChecker: ts.TypeChecker
): boolean {
  if (isPropertyName(node)) return false;
  const symbol = typeChecker.getSymbolAtLocation(node);
  const resolved =
    symbol && symbol.flags & ts.SymbolFlags.Alias
      ? typeChecker.getAliasedSymbol(symbol)
      : symbol;
  return isDomLibSymbol(resolved ?? undefined);
}

function nodeTouchesDom(node: ts.Node, typeChecker: ts.TypeChecker): boolean {
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    return typeOriginatesInDom(typeChecker.getTypeAtLocation(node.expression));
  }
  if (ts.isIdentifier(node)) return isDomIdentifier(node, typeChecker);
  return false;
}

function bodyTouchesDom(node: ts.Node, typeChecker: ts.TypeChecker): boolean {
  let found = false;
  const visit = (current: ts.Node): void => {
    if (found) return;
    if (nodeTouchesDom(current, typeChecker)) {
      found = true;
      return;
    }
    ts.forEachChild(current, visit);
  };
  visit(node);
  return found;
}

function collectDomLifecycleHooks(
  tsClass: ts.ClassLikeDeclaration,
  typeChecker: ts.TypeChecker
): Array<{ readonly hookName: string; readonly start: number }> {
  const matches: Array<{ readonly hookName: string; readonly start: number }> = [];
  for (const member of tsClass.members) {
    if (!ts.isMethodDeclaration(member) || !member.body) continue;
    if (!ts.isIdentifier(member.name)) continue;
    const hookName = member.name.text;
    if (!LIFECYCLE_HOOKS.has(hookName)) continue;
    if (bodyTouchesDom(member.body, typeChecker)) {
      matches.push({ hookName, start: member.getStart() });
    }
  }
  return matches;
}

export const preferAfterRenderOverAfterViewInitRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Prefer afterNextRender() over ngAfterViewInit/ngAfterContentInit for browser-only DOM access.',
    category: 'ssr',
    defaultSeverity: 'warn',
    tags: ['angular', 'ssr', 'lifecycle'],
    presets: ['strict', 'ssr', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'type-aware',
    recommendation: 'Move browser-only DOM access into `afterNextRender()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '16.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);
    let cachedSourceFile: ts.SourceFile | undefined | null = null;

    return {
      streamType: 'AnyAngularClass',
      onNode(streamNode: AnyAngularClassNode): void {
        const isComponentOrDirective =
          streamNode.decoratorName === 'Component' ||
          streamNode.decoratorName === 'Directive';
        if (!isComponentOrDirective || !typeInfo?.typeChecker) return;

        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const tsClass = findTsClassAtOxcNode(
          asAstNode(streamNode.node),
          cachedSourceFile
        );
        if (!tsClass) return;

        const hooks = collectDomLifecycleHooks(tsClass, typeInfo.typeChecker);
        for (const { hookName, start } of hooks) {
          const { line, column } = source.locator.location(start);
          context.report({
            message: `\`${hookName}\` contains DOM access that can run before browser-only APIs are safe.`,
            location: { file: context.filePath, line, column },
            severity: 'warn',
          });
        }
      },
    };
  },
});
