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

interface UnscopedEffectHit {
  readonly methodName: string;
  readonly offset: number;
}

function isOwnershipOptionProperty(propNode: AstNode | null | undefined): boolean {
  const prop = unwrapNode(propNode);
  if (prop?.type !== 'Property') return false;
  const keyNode = unwrapNode(prop.key);
  const key =
    keyNode?.type === 'Identifier'
      ? (keyNode.name as string)
      : getStaticPropertyName(keyNode) || '';

  if (key === 'injector') return true;
  if (key !== 'manualCleanup') return false;
  const value = unwrapNode(prop.value as AstNode);
  return value?.type === 'Literal' && value.value === true;
}

function hasExplicitLifecycleOwnership(node: AstNode): boolean {
  const args = Array.isArray(node.arguments) ? node.arguments : [];
  const options = unwrapNode(args[1]);
  if (!options || options.type !== 'ObjectExpression') return false;

  const properties = Array.isArray(options.properties)
    ? options.properties
    : [];
  return properties.some(isOwnershipOptionProperty);
}

function collectUnscopedEffectsInMethod(
  member: AstNode
): readonly UnscopedEffectHit[] {
  if (!member || !isMethodDefinition(member) || isConstructorMethod(member)) {
    return [];
  }
  const body = getMethodBody(member);
  if (!body) return [];

  const methodName = getMethodName(member);
  const hits: UnscopedEffectHit[] = [];
  for (const effectCall of findEffectCalls(body)) {
    if (isEffectCall(effectCall) && !hasExplicitLifecycleOwnership(effectCall)) {
      hits.push({ methodName, offset: getNodeStart(effectCall) });
    }
  }
  return hits;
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
        const classBody = getClassBody(asAstNode(classNodeWrapper.node));
        for (const member of classBody) {
          for (const hit of collectUnscopedEffectsInMethod(member)) {
            const { line, column } = source.locator.location(hit.offset);
            context.report({
              message: `effect() inside "${hit.methodName}" has no explicit lifecycle owner, so cleanup can be unclear.`,
              location: { file: context.filePath, line, column },
              severity: 'error',
            });
          }
        }
      },
    };
  },
});
