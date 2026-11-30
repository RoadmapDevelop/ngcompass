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
  type AngularTypeIndex,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  findTsClassAtOxcNode,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import { asAstNode } from '../../../inspection/ast-navigation.js';

const RULE_ID = 'no-ngzone';
const NGZONE_MESSAGE =
  'Do not inject NgZone; it is useless and does not work in a zoneless application.';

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

interface TypeCheckEnv {
  readonly checker: ts.TypeChecker;
  readonly types: AngularTypeIndex;
}

function isNgZoneSymbol(
  symbol: ts.Symbol | undefined,
  types: AngularTypeIndex
): boolean {
  return (
    !!symbol &&
    symbol.name === 'NgZone' &&
    types.isFromPackage(symbol, '@angular/core')
  );
}

function isInjectNgZoneCall(
  node: ts.CallExpression,
  env: TypeCheckEnv
): boolean {
  const callee = node.expression;
  if (!ts.isIdentifier(callee) || callee.text !== 'inject') return false;
  const arg = node.arguments[0];
  if (!arg) return false;

  const symbol = env.checker.getSymbolAtLocation(arg);
  const resolved =
    symbol && symbol.flags & ts.SymbolFlags.Alias
      ? env.checker.getAliasedSymbol(symbol)
      : symbol;
  return isNgZoneSymbol(resolved, env.types);
}

function isNgZoneParameter(
  node: ts.ParameterDeclaration,
  env: TypeCheckEnv
): boolean {
  if (!node.type) return false;
  const type = env.checker.getTypeFromTypeNode(node.type);
  return isNgZoneSymbol(type.aliasSymbol ?? type.symbol, env.types);
}

function collectNgZoneNodes(
  tsClass: ts.Node,
  env: TypeCheckEnv
): readonly ts.Node[] {
  const hits: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && isInjectNgZoneCall(node, env)) {
      hits.push(node);
    } else if (ts.isParameter(node) && isNgZoneParameter(node, env)) {
      hits.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(tsClass);
  return hits;
}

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
        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const tsClass = findTsClassAtOxcNode(
          asAstNode(classNodeWrapper.node),
          cachedSourceFile
        );
        if (!tsClass) return;

        const env: TypeCheckEnv = {
          checker: typeInfo.typeChecker,
          types: typeInfo.angularTypes,
        };
        for (const hit of collectNgZoneNodes(tsClass, env)) {
          const { line, column } = source.locator.location(hit.getStart());
          context.report({
            message: NGZONE_MESSAGE,
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        }
      },
    };
  },
});
