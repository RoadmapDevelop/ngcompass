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
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-ngzone';

const CODE_EXAMPLE = `// Before (NgZone injection is dead code in zoneless):
@Component({ template: '' })
export class MyComponent {
  constructor(private zone: NgZone) {}
}

// After:
@Component({ template: '' })
export class MyComponent {
  constructor() {}
}`;

export const noNgZoneRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow injecting NgZone in zoneless Angular applications.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'zoneless'],
    presets: ['strict', 'zoneless', 'all'],
    analysisKind: 'type-aware',
    recommendation: 'Remove NgZone injections and runOutsideAngular/run calls.',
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
      onNode(classNodeWrapper: AnyAngularClassNode): void {
        if (!typeInfo?.typeChecker || !typeInfo.angularTypes) return;
        const checker = typeInfo.typeChecker;
        const types = typeInfo.angularTypes;

        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const tsClass = findTsClassAtOxcNode(
          classNodeWrapper.node as unknown as AstNode,
          cachedSourceFile
        );
        if (!tsClass) return;

        const reportNgZone = (node: ts.Node): void => {
          const { line, column } = source.locator.location(node.getStart());
          context.report({
            message:
              'Do not inject NgZone; it is useless and does not work in a zoneless application.',
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        };

        const visit = (node: ts.Node): void => {
          if (ts.isCallExpression(node)) {
            const callee = node.expression;
            if (ts.isIdentifier(callee) && callee.text === 'inject') {
              const arg = node.arguments[0];
              if (arg) {
                const symbol = checker.getSymbolAtLocation(arg);
                const resolved =
                  symbol && symbol.flags & ts.SymbolFlags.Alias
                    ? checker.getAliasedSymbol(symbol)
                    : symbol;
                if (
                  resolved &&
                  resolved.name === 'NgZone' &&
                  types.isFromPackage(resolved, '@angular/core')
                ) {
                  reportNgZone(node);
                }
              }
            }
          } else if (ts.isParameter(node) && node.type) {
            const type = checker.getTypeFromTypeNode(node.type);
            const symbol = type.aliasSymbol ?? type.symbol;
            if (
              symbol &&
              symbol.name === 'NgZone' &&
              types.isFromPackage(symbol, '@angular/core')
            ) {
              reportNgZone(node);
            }
          }
          ts.forEachChild(node, visit);
        };

        visit(tsClass);
      },
    };
  },
});
