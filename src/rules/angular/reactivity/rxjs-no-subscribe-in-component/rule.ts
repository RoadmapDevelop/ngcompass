import type ts from 'typescript';
import {
  type CallExpression,
} from '../../../../languages/index.js';
import {
  ANGULAR_PROJECT_CAPABILITY,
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
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
  asAstNode,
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

const RULE_ID = 'rxjs-no-subscribe-in-component';

const CODE_EXAMPLE = `// Reactive state (data derived from a stream) → use toSignal() or async pipe:
// Before:
ngOnInit() { this.data$.subscribe(val => this.value = val); }
// After:
value = toSignal(this.data$, { initialValue: defaultVal });

// Imperative action (user-triggered, one-shot) → subscription is fine, add teardown:
// Before:
onSave() { this.api.save(this.form.value).subscribe(res => this.notify(res)); }
// After (HTTP auto-completes — takeUntilDestroyed optional but harmless):
onSave() {
  this.api.save(this.form.value)
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe(res => this.notify(res));
}`;

function isFireAndForget(node: AstNode): boolean {
  const callee = unwrapNode(node.callee);
  if (!callee || !isMemberExpressionLike(callee)) return false;

  const receiver = unwrapNode(callee.object);
  if (!receiver) return false;

  if (receiver.type === 'CallExpression') {
    const pipeCallee = unwrapNode(receiver.callee);
    if (
      isMemberExpressionLike(pipeCallee) &&
      getStaticPropertyName(pipeCallee) === 'pipe'
    ) {
      const args = Array.isArray(receiver.arguments) ? receiver.arguments : [];
      const hasSingleEmission = args.some((arg) => {
        const call = unwrapNode(arg);
        if (call?.type !== 'CallExpression') return false;
        const name = unwrapNode(call.callee)?.name;
        return name === 'take' || name === 'first';
      });
      if (hasSingleEmission) return true;
    }
  }

  return isLikelyHttpObservable(findObservableSourceCall(receiver));
}

function getFailureMessage(
  astNode: AstNode,
  templateRefs: ReadonlySet<string> | undefined
): string {
  const generic =
    'Open-ended subscriptions in components can outlive the component and make state harder to track.';
  if (!templateRefs) return generic;

  const callee = unwrapNode(astNode.callee);
  const receiver = unwrapNode(callee?.object);
  const propName = receiver ? getStaticPropertyName(receiver) : null;
  if (!propName) return generic;

  const baseName = propName.endsWith('$') ? propName.slice(0, -1) : propName;
  if (templateRefs.has(propName) || templateRefs.has(baseName)) {
    return `'${propName}' is read by the template, so subscribing manually adds state and teardown work the template can own.`;
  }

  return generic;
}

export const rxjsNoSubscribeInComponentRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow open-ended .subscribe() calls in Angular components and directives.',
    category: 'reactivity',
    defaultSeverity: 'error',
    tags: ['angular', 'rxjs', 'zoneless'],
    presets: ['recommended', 'strict', 'reactivity', 'zoneless', 'all'],
    analysisKind: 'type-aware',
    recommendation:
      'Use `toSignal()` or the `async` pipe for view state; add `takeUntilDestroyed()` for long-lived imperative subscriptions.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
      requireCapability(ANGULAR_PROJECT_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
    framework: { id: 'angular' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);
    const projectInfo = context.capabilities.get(ANGULAR_PROJECT_CAPABILITY);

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

        const astNode = asAstNode(node);
        if (!isSubscribeCall(astNode) || isFireAndForget(astNode)) return;

        const callee = unwrapNode(astNode.callee);
        const receiver = unwrapNode(callee?.object);
        if (receiver && hasTeardownInReceiverChain(receiver)) return;

        if (hasManualTeardown === undefined) {
          hasManualTeardown = hasManualTeardownInSourceFile(getSourceFile());
        }
        if (hasManualTeardown) return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message: getFailureMessage(
            astNode,
            projectInfo?.crossRef?.templateReferences
          ),
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
