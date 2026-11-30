import type {
  CallExpression,
} from '../../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  childNodes,
  getNodeStart,
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'rxjs-no-nested-subscribe';
const SUBSCRIBE_METHOD = 'subscribe';
const OBSERVER_HANDLER_NAMES: ReadonlySet<string> = new Set([
  'next',
  'error',
  'complete',
]);
const FUNCTION_NODE_TYPES: ReadonlySet<string> = new Set([
  'ArrowFunctionExpression',
  'FunctionExpression',
  'FunctionDeclaration',
]);

const CODE_EXAMPLE = `// Before:
this.user$.subscribe(user => {
  this.posts$.subscribe(posts => {
    this.render(user, posts);
  });
});

// After:
this.user$.pipe(
  switchMap(user => this.posts$.pipe(map(posts => ({ user, posts }))))
).subscribe(({ user, posts }) => this.render(user, posts));`;

function isFunctionBoundaryNode(node: AstNode): boolean {
  return !!node.type && FUNCTION_NODE_TYPES.has(node.type);
}

function isSubscribeCallNode(node: AstNode): boolean {
  if (node.type !== 'CallExpression') return false;
  const callee = unwrapNode(node.callee);
  if (!isMemberExpressionLike(callee)) return false;
  return getStaticPropertyName(callee) === SUBSCRIBE_METHOD;
}

function isSubscribeHandler(
  node: AstNode | null | undefined
): node is AstNode {
  if (!node) return false;
  return (
    node.type === 'ArrowFunctionExpression' ||
    node.type === 'FunctionExpression'
  );
}

function getObjectPropertyName(node: AstNode): string {
  const key = unwrapNode(node.key);
  if (!key) return '';
  return key.type === 'Identifier'
    ? (key.name as string)
    : getStaticPropertyName(key) || '';
}

function getHandlersFromArgs(args: readonly AstNode[]): AstNode[] {
  const handlers: AstNode[] = [];
  for (let i = 0; i < Math.min(args.length, 3); i++) {
    const arg = unwrapNode(args[i]);
    if (isSubscribeHandler(arg)) handlers.push(arg);
  }
  return handlers;
}

function getHandlersFromObserver(observer: AstNode): AstNode[] {
  if (observer.type !== 'ObjectExpression') return [];
  const handlers: AstNode[] = [];
  const properties = Array.isArray(observer.properties)
    ? observer.properties
    : [];

  for (const propertyNode of properties) {
    const property = unwrapNode(propertyNode);
    if (
      property?.type !== 'Property' ||
      !OBSERVER_HANDLER_NAMES.has(getObjectPropertyName(property))
    ) {
      continue;
    }
    const value = unwrapNode(property.value as AstNode);
    if (isSubscribeHandler(value)) handlers.push(value);
  }
  return handlers;
}

function getSubscribeHandlers(node: AstNode): AstNode[] {
  if (!isSubscribeCallNode(node)) return [];
  const args = Array.isArray(node.arguments) ? node.arguments : [];
  if (args.length === 0) return [];

  const firstArg = unwrapNode(args[0]);
  if (firstArg?.type === 'ObjectExpression') {
    return getHandlersFromObserver(firstArg);
  }
  return getHandlersFromArgs(args);
}

function containsNestedSubscribe(root: AstNode): boolean {
  const stack: AstNode[] = [root];

  while (stack.length > 0) {
    const node = unwrapNode(stack.pop());
    if (!node) continue;

    if (node !== root && isSubscribeCallNode(node)) return true;
    if (node !== root && isFunctionBoundaryNode(node)) continue;

    for (const child of childNodes(node)) {
      stack.push(child);
    }
  }
  return false;
}

export const rxjsNoNestedSubscribeRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow nested .subscribe() calls inside RxJS subscription callbacks.',
    category: 'correctness',
    defaultSeverity: 'warn',
    tags: ['rxjs', 'correctness'],
    presets: ['recommended', 'strict', 'reactivity', 'all'],
    presetSeverities: {
      recommended: 'error',
      strict: 'error',
      reactivity: 'error',
    },
    analysisKind: 'syntax',
    recommendation:
      'Flatten the stream with `switchMap`, `mergeMap`, `concatMap`, or `exhaustMap`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        const astNode = asAstNode(node);
        if (!isSubscribeCallNode(astNode)) return;

        const handlers = getSubscribeHandlers(astNode);
        for (const handler of handlers) {
          const body = unwrapNode(handler.body as AstNode);
          if (body && containsNestedSubscribe(body)) {
            const { line, column } = source.locator.location(
              getNodeStart(astNode)
            );
            context.report({
              message:
                'Nested subscribe() calls make stream lifetimes harder to reason about and can leak work.',
              location: { file: context.filePath, line, column },
              severity: 'error',
            });
            return;
          }
        }
      },
    };
  },
});
