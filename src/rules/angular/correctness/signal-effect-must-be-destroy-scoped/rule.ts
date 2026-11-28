import type {
  AnyAngularClassNode,
} from '../../../../languages/index.js';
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
  getClassBody,
  getMethodBody,
  getMethodName,
  isConstructorMethod,
  isMethodDefinition,
} from '../../../inspection/class-members.js';
import { findEffectCalls } from '../../../inspection/signal-patterns.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'signal-effect-must-be-destroy-scoped';

const CODE_EXAMPLE = `// Before:
ngAfterViewInit() {
  effect(() => console.log(this.count()));  // no injection context!
}

// After (option A - field initializer):
logEffect = effect(() => console.log(this.count()));

// After (option B - explicit injector):
ngAfterViewInit() {
  effect(() => console.log(this.count()), { injector: this.injector });
}`;

function isEffectCall(node: AstNode): boolean {
  if (node.type !== 'CallExpression') return false;
  const callee = unwrapNode(node.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier') return callee.name === 'effect';
  if (isMemberExpressionLike(callee)) {
    return getStaticPropertyName(callee) === 'effect';
  }
  return false;
}

function hasExplicitLifecycleOwnership(node: AstNode): boolean {
  const args = Array.isArray(node.arguments) ? node.arguments : [];
  const options = unwrapNode(args[1]);
  if (!options || options.type !== 'ObjectExpression') return false;

  const properties = Array.isArray(options.properties)
    ? options.properties
    : [];
  for (const propNode of properties) {
    const prop = unwrapNode(propNode);
    if (prop?.type !== 'Property') continue;
    const keyNode = unwrapNode(prop.key);
    const key =
      keyNode?.type === 'Identifier'
        ? (keyNode.name as string)
        : getStaticPropertyName(keyNode) || '';

    if (key === 'injector') return true;
    if (key === 'manualCleanup') {
      const value = unwrapNode(prop.value as AstNode);
      if (value?.type === 'Literal' && value.value === true) return true;
    }
  }
  return false;
}

export const signalEffectDestroyScopedRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Require signal effect() calls outside injection contexts to specify an injector or manualCleanup.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'signals', 'correctness'],
    presets: ['recommended', 'strict', 'reactivity', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Create the effect in an injection context or pass an explicit `{ injector }`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '16.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'AnyAngularClass',
      onNode(classNodeWrapper: AnyAngularClassNode): void {
        const classNode = asAstNode(classNodeWrapper.node);
        const classBody = getClassBody(classNode);
        if (classBody.length === 0) return;

        for (const member of classBody) {
          if (!member || !isMethodDefinition(member) || isConstructorMethod(member)) {
            continue;
          }
          const body = getMethodBody(member);
          if (!body) continue;

          const methodName = getMethodName(member);
          for (const effectCall of findEffectCalls(body)) {
            if (
              isEffectCall(effectCall) &&
              !hasExplicitLifecycleOwnership(effectCall)
            ) {
              const { line, column } = source.locator.location(
                getNodeStart(effectCall)
              );
              context.report({
                message: `effect() inside "${methodName}" has no explicit lifecycle owner, so cleanup can be unclear.`,
                location: { file: context.filePath, line, column },
                severity: 'error',
              });
            }
          }
        }
      },
    };
  },
});
