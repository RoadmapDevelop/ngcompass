import type ts from 'typescript';
import {
  type CallExpression,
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
  getNodeStart,
  isMemberExpressionLike,
  unwrapNode,
} from '../../../inspection/ast-navigation.js';
import {
  findObservableSourceCall,
  hasTeardownInReceiverChain,
  isLikelyHttpObservable,
  isSubscribeCall,
} from '../../../inspection/rxjs-patterns.js';
import {
  hasManualTeardownInSourceFile,
  isAngularComponentOrDirectiveSource,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'rxjs-require-takeUntilDestroyed';

const CODE_EXAMPLE = `// Before:
this.data$.subscribe(val => this.process(val));

// After:
this.data$.pipe(
  takeUntilDestroyed(this.destroyRef)
).subscribe(val => this.process(val));`;

export { hasManualTeardownInSourceFile };

export const rxjsRequireTakeUntilDestroyedRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Require takeUntilDestroyed() or another teardown operator on component subscriptions.',
    category: 'reactivity',
    defaultSeverity: 'error',
    tags: ['angular', 'rxjs', 'memory-leak'],
    presets: ['recommended', 'strict', 'reactivity', 'all'],
    analysisKind: 'type-aware',
    recommendation:
      'Add `takeUntilDestroyed()` or another teardown operator before `subscribe()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
    framework: { id: 'angular', minVersion: '16.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);

    let cachedSourceFile: ts.SourceFile | undefined | null = null;
    let isComponentFile: boolean | undefined;
    let hasManualTeardown: boolean | undefined;

    const getSourceFile = (): ts.SourceFile | undefined => {
      if (cachedSourceFile === null) {
        cachedSourceFile = resolveSourceFile(source, tsAst);
      }
      return cachedSourceFile;
    };

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        if (isComponentFile === undefined) {
          isComponentFile = isAngularComponentOrDirectiveSource(
            getSourceFile(),
            typeInfo?.typeChecker,
            typeInfo?.angularTypes
          );
        }
        if (!isComponentFile) return;

        const astNode = node as unknown as AstNode;
        if (!isSubscribeCall(astNode)) return;

        const callee = unwrapNode(astNode.callee);
        const receiver = isMemberExpressionLike(callee) ? callee?.object : null;

        if (receiver && hasTeardownInReceiverChain(receiver)) return;

        const sourceCall = findObservableSourceCall(receiver);
        if (isLikelyHttpObservable(sourceCall)) return;

        if (hasManualTeardown === undefined) {
          hasManualTeardown = hasManualTeardownInSourceFile(getSourceFile());
        }
        if (hasManualTeardown) return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message:
            'A component subscription without teardown can keep running after the component is destroyed.',
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
