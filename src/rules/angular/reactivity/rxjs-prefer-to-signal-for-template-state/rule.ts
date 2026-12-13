import ts from 'typescript';
import {
  type AnyAngularClassNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TEMPLATE_AST_CAPABILITY,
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

const RULE_ID = 'rxjs-prefer-toSignal-for-template-state';

const CODE_EXAMPLE = `// Before:
data$ = this.http.get('/api/data').pipe(shareReplay(1));
// template: {{ data$ | async }}

// After:
data = toSignal(this.http.get('/api/data'), { initialValue: null });
// template: {{ data() }}`;

function getMemberName(member: ts.PropertyDeclaration): string | undefined {
  if (ts.isIdentifier(member.name)) return member.name.text;
  if (ts.isStringLiteral(member.name)) return member.name.text;
  return undefined;
}

function stripDollar(name: string): string {
  return name.endsWith('$') ? name.slice(0, -1) : name;
}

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

interface TypeCheckEnv {
  readonly typeChecker: ts.TypeChecker;
  readonly angularTypes: AngularTypeIndex;
}

interface TemplateObservableHit {
  readonly name: string;
  readonly offset: number;
}

function isTemplateObservableMember(
  member: ts.PropertyDeclaration,
  templateRefs: ReadonlySet<string>,
  env: TypeCheckEnv
): string | undefined {
  const name = getMemberName(member);
  if (!name) return undefined;
  if (!templateRefs.has(name) && !templateRefs.has(stripDollar(name))) {
    return undefined;
  }
  if (hasAngularOutputDecorator(member, env.typeChecker, env.angularTypes)) {
    return undefined;
  }
  const memberType = env.typeChecker.getTypeAtLocation(member);
  if (
    !env.angularTypes.isObservable(memberType) &&
    !env.angularTypes.isSubjectLike(memberType)
  ) {
    return undefined;
  }
  return name;
}

function collectTemplateObservableHits(
  tsClass: ts.ClassLikeDeclaration,
  templateRefs: ReadonlySet<string>,
  env: TypeCheckEnv
): readonly TemplateObservableHit[] {
  const hits: TemplateObservableHit[] = [];
  for (const member of tsClass.members) {
    if (!ts.isPropertyDeclaration(member)) continue;
    const name = isTemplateObservableMember(member, templateRefs, env);
    if (name) hits.push({ name, offset: member.getStart() });
  }
  return hits;
}

function isComponentClassNode(streamNode: AnyAngularClassNode): boolean {
  const meta = (
    streamNode as { readonly metadata?: { readonly type?: string } }
  ).metadata;
  return meta?.type === 'Component';
}

export const rxjsPreferToSignalRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Prefer toSignal() for component observables consumed in the template.',
    category: 'reactivity',
    defaultSeverity: 'warn',
    tags: ['angular', 'rxjs', 'signals', 'performance'],
    presets: ['strict', 'performance', 'reactivity', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'project',
    recommendation:
      'Convert template-used observables to `toSignal()` and read them as signals in the template.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
      requireCapability(ANGULAR_PROJECT_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '16.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);
    const projectInfo = context.capabilities.get(ANGULAR_PROJECT_CAPABILITY);
    let sourceFile: ts.SourceFile | undefined | null = null;

    return {
      streamType: 'AnyAngularClass',
      onNode(streamNode: AnyAngularClassNode): void {
        const templateRefs = projectInfo?.crossRef?.templateReferences;
        if (!isComponentClassNode(streamNode) || templateRefs === undefined) {
          return;
        }
        if (!typeInfo?.typeChecker || !typeInfo.angularTypes) return;
        if (sourceFile === null) sourceFile = resolveSourceFile(source, tsAst);

        const tsClass = findTsClassAtOxcNode(
          asAstNode(streamNode.node),
          sourceFile
        );
        if (!tsClass) return;

        const env: TypeCheckEnv = {
          typeChecker: typeInfo.typeChecker,
          angularTypes: typeInfo.angularTypes,
        };
        for (const hit of collectTemplateObservableHits(tsClass, templateRefs, env)) {
          const { line, column } = source.locator.location(hit.offset);
          context.report({
            message: `Observable "${hit.name}" is read by the template, which can add async-pipe churn and weaker signal integration.`,
            location: { file: context.filePath, line, column },
            severity: 'warn',
          });
        }
      },
    };
  },
});
