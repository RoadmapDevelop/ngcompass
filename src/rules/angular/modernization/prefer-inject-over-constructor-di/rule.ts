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

const RULE_ID = 'prefer-inject-over-constructor-di';

const CODE_EXAMPLE = `// Before:
constructor(private http: HttpClient, private router: Router) { }

// After:
private http = inject(HttpClient);
private router = inject(Router);`;

const DI_PARAMETER_DECORATORS = new Set([
  'Inject',
  'Optional',
  'Self',
  'SkipSelf',
  'Host',
]);

interface DiParameter {
  readonly name: string;
  readonly typeText: string;
}

function getDecoratorIdentifier(dec: ts.Decorator): ts.Identifier | undefined {
  const expr = ts.isCallExpression(dec.expression)
    ? dec.expression.expression
    : dec.expression;
  return ts.isIdentifier(expr) ? expr : undefined;
}

function hasAngularDiDecorator(
  param: ts.ParameterDeclaration,
  typeChecker: ts.TypeChecker,
  angularTypes: AngularTypeIndex
): boolean {
  const decorators = ts.getDecorators(param);
  if (!decorators || decorators.length === 0) return false;

  for (const dec of decorators) {
    const calleeIdent = getDecoratorIdentifier(dec);
    if (!calleeIdent || !DI_PARAMETER_DECORATORS.has(calleeIdent.text)) {
      continue;
    }

    const symbol = typeChecker.getSymbolAtLocation(calleeIdent);
    const resolved =
      symbol && symbol.flags & ts.SymbolFlags.Alias
        ? typeChecker.getAliasedSymbol(symbol)
        : symbol;
    if (angularTypes.isFromAngularCore(resolved)) return true;
  }
  return false;
}

function isDiParameter(
  param: ts.ParameterDeclaration,
  typeChecker: ts.TypeChecker,
  angularTypes: AngularTypeIndex
): boolean {
  if (hasAngularDiDecorator(param, typeChecker, angularTypes)) return true;

  if (!param.type) return false;

  const type = typeChecker.getTypeFromTypeNode(param.type);
  if (angularTypes.isInjectionToken(type)) return true;

  const typeSymbol = type.aliasSymbol ?? type.symbol;
  if (!typeSymbol) return false;

  return angularTypes.isInjectableClass(typeSymbol);
}

interface ConstructorDiHit {
  readonly offset: number;
  readonly offenders: string;
}

function describeParameter(param: ts.ParameterDeclaration): DiParameter {
  const name = ts.isIdentifier(param.name) ? param.name.text : '<binding>';
  const typeText = param.type ? param.type.getText() : '<inferred>';
  return { name, typeText };
}

function findConstructorDiHit(
  tsClass: ts.ClassLikeDeclaration,
  typeChecker: ts.TypeChecker,
  angularTypes: AngularTypeIndex
): ConstructorDiHit | undefined {
  const ctor = tsClass.members.find(ts.isConstructorDeclaration);
  if (!ctor || ctor.parameters.length === 0) return undefined;

  const diParams: DiParameter[] = [];
  for (const param of ctor.parameters) {
    if (isDiParameter(param, typeChecker, angularTypes)) {
      diParams.push(describeParameter(param));
    }
  }
  if (diParams.length === 0) return undefined;

  return {
    offset: ctor.getStart(),
    offenders: diParams.map((p) => `${p.name}: ${p.typeText}`).join(', '),
  };
}

export const preferInjectRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Prefer inject() field initializers over constructor-based dependency injection.',
    category: 'modern-api',
    defaultSeverity: 'warn',
    tags: ['angular', 'di', 'modern-api'],
    presets: ['all'],
    analysisKind: 'type-aware',
    recommendation:
      'Replace constructor parameters with field initializers that call `inject()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '14.0' },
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

        const hit = findConstructorDiHit(
          tsClass,
          typeInfo.typeChecker,
          typeInfo.angularTypes
        );
        if (!hit) return;

        const { line, column } = source.locator.location(hit.offset);
        context.report({
          message: `Constructor dependency injection makes class setup less composable than inject(). Offending params: ${hit.offenders}.`,
          location: { file: context.filePath, line, column },
          severity: 'warn',
        });
      },
    };
  },
});
