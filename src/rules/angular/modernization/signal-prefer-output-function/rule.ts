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

const RULE_ID = 'signal-prefer-output-function';

const CODE_EXAMPLE = `// Before:
@Output() selected = new EventEmitter<Item>();

// After:
selected = output<Item>();`;

function hasAngularOutputDecorator(
  member: ts.PropertyDeclaration,
  typeChecker: ts.TypeChecker,
  angularTypes: AngularTypeIndex
): boolean {
  const decorators = ts.getDecorators(member);
  if (!decorators) return false;

  for (const dec of decorators) {
    const expr = ts.isCallExpression(dec.expression)
      ? dec.expression.expression
      : dec.expression;
    if (!ts.isIdentifier(expr) || expr.text !== 'Output') continue;

    const symbol = typeChecker.getSymbolAtLocation(expr);
    const resolved =
      symbol && symbol.flags & ts.SymbolFlags.Alias
        ? typeChecker.getAliasedSymbol(symbol)
        : symbol;
    if (angularTypes.isFromAngularCore(resolved)) return true;
  }
  return false;
}

function memberIsEventEmitter(
  member: ts.PropertyDeclaration,
  typeChecker: ts.TypeChecker,
  angularTypes: AngularTypeIndex
): boolean {
  if (member.type) {
    const declaredType = typeChecker.getTypeFromTypeNode(member.type);
    if (angularTypes.isEventEmitter(declaredType)) return true;
  }

  if (member.initializer) {
    const initType = typeChecker.getTypeAtLocation(member.initializer);
    if (angularTypes.isEventEmitter(initType)) return true;
  }

  const symbol = typeChecker.getSymbolAtLocation(member.name);
  if (symbol) {
    const symbolType = typeChecker.getTypeOfSymbolAtLocation(symbol, member);
    if (angularTypes.isEventEmitter(symbolType)) return true;
  }

  return false;
}

interface OutputEmitterHit {
  readonly name: string;
  readonly offset: number;
}

function getPropertyName(member: ts.PropertyDeclaration): string | undefined {
  const name = member.name;
  if (ts.isIdentifier(name)) return name.text;
  if (ts.isStringLiteral(name)) return name.text;
  return undefined;
}

function collectOutputEventEmitters(
  tsClass: ts.ClassLikeDeclaration,
  typeChecker: ts.TypeChecker,
  angularTypes: AngularTypeIndex
): readonly OutputEmitterHit[] {
  const hits: OutputEmitterHit[] = [];
  for (const member of tsClass.members) {
    if (!ts.isPropertyDeclaration(member)) continue;
    if (!hasAngularOutputDecorator(member, typeChecker, angularTypes)) continue;
    if (!memberIsEventEmitter(member, typeChecker, angularTypes)) continue;

    hits.push({
      name: getPropertyName(member) ?? '(unknown)',
      offset: member.getStart(),
    });
  }
  return hits;
}

function isComponentOrDirective(wrapper: AnyAngularClassNode): boolean {
  return (
    wrapper.decoratorName === 'Component' ||
    wrapper.decoratorName === 'Directive'
  );
}

export const signalPreferOutputFunctionRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Prefer output() function over @Output() EventEmitter declarations.',
    category: 'modern-api',
    defaultSeverity: 'warn',
    tags: ['angular', 'signals', 'modern-api', 'zoneless'],
    presets: ['strict', 'reactivity', 'zoneless', 'all'],
    presetSeverities: { strict: 'error', zoneless: 'error' },
    analysisKind: 'type-aware',
    recommendation: 'Replace `@Output() EventEmitter` with `output<T>()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '17.3' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);
    let cachedSourceFile: ts.SourceFile | undefined | null = null;

    return {
      streamType: 'AnyAngularClass',
      onNode(classNodeWrapper: AnyAngularClassNode): void {
        if (!isComponentOrDirective(classNodeWrapper)) return;
        if (!typeInfo?.typeChecker || !typeInfo.angularTypes) return;
        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const tsClass = findTsClassAtOxcNode(
          asAstNode(classNodeWrapper.node),
          cachedSourceFile
        );
        if (!tsClass) return;

        for (const hit of collectOutputEventEmitters(
          tsClass,
          typeInfo.typeChecker,
          typeInfo.angularTypes
        )) {
          const { line, column } = source.locator.location(hit.offset);
          context.report({
            message: `'${hit.name}' uses @Output() EventEmitter, which adds boilerplate compared with output().`,
            location: { file: context.filePath, line, column },
            severity: 'warn',
          });
        }
      },
    };
  },
});
