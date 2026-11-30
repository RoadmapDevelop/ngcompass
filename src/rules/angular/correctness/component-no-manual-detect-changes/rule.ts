import ts from 'typescript';
import {
  ChangeDetectionStrategy,
  analyzeComponent,
  type AnyAngularClassNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_TYPE_CHECKER_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  optionalCapability,
  requireCapability,
  type AngularTypeIndex,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  findTsClassAtOxcNode,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import type { AstNode } from '../../../models/index.js';
import { asAstNode } from '../../../inspection/ast-navigation.js';

const RULE_ID = 'component-no-manual-detect-changes';
const DISCOURAGED_CDR_METHODS: ReadonlySet<string> = new Set([
  'detectChanges',
  'markForCheck',
]);

const CODE_EXAMPLE = `// Before:
this.cdr.detectChanges();
this.cdr.markForCheck();

// After:
// Use signals for reactive state:
count = signal(0);
// Template automatically updates when signal changes`;

interface ComponentInfo {
  readonly isComponent: boolean;
  readonly isOnPush: boolean;
}

interface TypeCheckEnv {
  readonly typeChecker: ts.TypeChecker;
  readonly angularTypes: AngularTypeIndex;
}

interface CdrCallHit {
  readonly message: string;
  readonly severity: 'error' | 'warn';
  readonly offset: number;
}

function describeComponent(classNode: AstNode): ComponentInfo {
  const metadata = analyzeComponent(classNode as never);
  if (metadata?.type !== 'Component') {
    return { isComponent: false, isOnPush: false };
  }
  const isOnPush =
    metadata.changeDetection?.kind === 'literal' &&
    metadata.changeDetection.value === ChangeDetectionStrategy.OnPush;
  return { isComponent: true, isOnPush };
}

function classifyCdrCall(
  call: ts.CallExpression,
  env: TypeCheckEnv,
  info: ComponentInfo
): CdrCallHit | null {
  if (!ts.isPropertyAccessExpression(call.expression)) return null;

  const methodName = call.expression.name.text;
  if (!DISCOURAGED_CDR_METHODS.has(methodName)) return null;
  if (info.isOnPush && methodName === 'markForCheck') return null;

  const receiverType = env.typeChecker.getTypeAtLocation(
    call.expression.expression
  );
  if (!env.angularTypes.isChangeDetectorRef(receiverType)) return null;

  return {
    message: info.isOnPush
      ? 'Manual change detection in an OnPush component couples rendering to imperative calls.'
      : `Manual change detection (${methodName}) can hide state-flow bugs and make rendering harder to predict.`,
    severity: info.isOnPush ? 'warn' : 'error',
    offset: call.getStart(),
  };
}

function collectCdrCallHits(
  tsClass: ts.Node,
  env: TypeCheckEnv,
  info: ComponentInfo
): readonly CdrCallHit[] {
  const hits: CdrCallHit[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const hit = classifyCdrCall(node, env, info);
      if (hit) hits.push(hit);
    }
    ts.forEachChild(node, visit);
  };
  visit(tsClass);
  return hits;
}

export const componentNoManualDetectChangesRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow manual ChangeDetectorRef.detectChanges() and markForCheck() calls in Angular components.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'change-detection', 'performance'],
    presets: ['recommended', 'strict', 'performance', 'all'],
    analysisKind: 'type-aware',
    recommendation:
      'Use signals, `async` pipe, or input-driven state instead of calling `detectChanges()` or `markForCheck()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      optionalCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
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
        const oxcClass = asAstNode(classNodeWrapper.node);
        const info = describeComponent(oxcClass);
        if (!info.isComponent) return;
        if (!typeInfo?.typeChecker || !typeInfo.angularTypes) return;

        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const tsClass = findTsClassAtOxcNode(oxcClass, cachedSourceFile);
        if (!tsClass) return;

        const env: TypeCheckEnv = {
          typeChecker: typeInfo.typeChecker,
          angularTypes: typeInfo.angularTypes,
        };
        for (const hit of collectCdrCallHits(tsClass, env, info)) {
          const { line, column } = source.locator.location(hit.offset);
          context.report({
            message: hit.message,
            location: { file: context.filePath, line, column },
            severity: hit.severity,
          });
        }
      },
    };
  },
});
