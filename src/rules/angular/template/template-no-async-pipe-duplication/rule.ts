import {
  type TemplateExpressionNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_TEMPLATE_AST_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
} from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'template-no-async-pipe-duplication';

const CODE_EXAMPLE = `// Before:
<div>{{ user$ | async }}</div>
<span>{{ user$ | async }}</span>

// After:
@if (user$ | async; as user) {
  <div>{{ user }}</div>
  <span>{{ user }}</span>
}`;

function findAsyncExpression(
  nodeRaw: AstNode | null | undefined
): AstNode | null {
  const node = unwrapNode(nodeRaw);
  if (!node) return null;
  if (node.type === 'BinaryExpression' && node.operator === '|') {
    const right = unwrapNode(node.right);
    if (right?.type === 'Identifier' && right.name === 'async') {
      return unwrapNode(node.left);
    }
    return findAsyncExpression(node.left);
  }
  return null;
}

function stringifyLiteral(node: AstNode): string | null {
  const value = node.value;
  if (value === null) return 'null';
  const kind = typeof value;
  if (
    kind === 'string' ||
    kind === 'number' ||
    kind === 'boolean' ||
    kind === 'bigint'
  ) {
    return String(value);
  }
  return null;
}

function stringifyCallExpr(node: AstNode, depth: number): string {
  const callee = stringifyExpr(node.callee, depth + 1);
  const rawArgs = Array.isArray(node.arguments) ? node.arguments : [];
  const args = rawArgs.map((arg) => stringifyExpr(arg, depth + 1) ?? '?');
  return `${callee}(${args.join(',')})`;
}

function stringifyMemberExpr(node: AstNode, depth: number): string | null {
  const obj = stringifyExpr(node.object, depth + 1);
  const prop = getStaticPropertyName(node);
  return obj && prop ? `${obj}.${prop}` : null;
}

function stringifyBinaryLikeExpr(node: AstNode, depth: number): string | null {
  if (node.type === 'BinaryExpression' && node.operator === '|') return null;
  const left = stringifyExpr(node.left, depth + 1);
  const right = stringifyExpr(node.right, depth + 1);
  return left && right ? `${left}${node.operator}${right}` : null;
}

function stringifyArrayExpr(node: AstNode, depth: number): string {
  const elements = (node.elements ?? []).map(
    (el) => stringifyExpr(el, depth + 1) ?? '?'
  );
  return `[${elements.join(',')}]`;
}

function stringifyObjectExpr(node: AstNode, depth: number): string {
  const props = (node.properties ?? []).map((prop) => {
    const key = prop.key ? stringifyExpr(prop.key, depth + 1) : '?';
    const val = prop.value
      ? stringifyExpr(prop.value as AstNode, depth + 1)
      : '?';
    return `${key}:${val}`;
  });
  return `{${props.join(',')}}`;
}

type ExprStringifier = (node: AstNode, depth: number) => string | null;

const EXPR_STRINGIFIERS: ReadonlyMap<string, ExprStringifier> = new Map([
  ['Identifier', (node) => node.name as string],
  ['ThisExpression', () => 'this'],
  ['Literal', (node) => stringifyLiteral(node)],
  ['CallExpression', stringifyCallExpr],
  [
    'UnaryExpression',
    (node, depth) => `${node.operator}${stringifyExpr(node.argument, depth + 1)}`,
  ],
  [
    'ConditionalExpression',
    (node, depth) =>
      `${stringifyExpr(node.test, depth + 1)}?${stringifyExpr(node.consequent, depth + 1)}:${stringifyExpr(node.alternate, depth + 1)}`,
  ],
  [
    'OptionalExpression',
    (node, depth) => stringifyExpr(node.expression, depth + 1),
  ],
  [
    'ChainExpression',
    (node, depth) => stringifyExpr(node.expression, depth + 1),
  ],
  ['LogicalExpression', stringifyBinaryLikeExpr],
  ['BinaryExpression', stringifyBinaryLikeExpr],
  ['AssignmentExpression', stringifyBinaryLikeExpr],
  ['ArrayExpression', stringifyArrayExpr],
  ['ObjectExpression', stringifyObjectExpr],
  ['TemplateLiteral', () => '`tmpl`'],
]);

function stringifyExpr(
  node: AstNode | null | undefined,
  depth = 0
): string | null {
  if (!node || depth > 10) return null;
  if (isMemberExpressionLike(node)) return stringifyMemberExpr(node, depth);
  const handler = node.type ? EXPR_STRINGIFIERS.get(node.type) : undefined;
  return handler ? handler(node, depth) : null;
}

export const templateNoAsyncPipeDuplicationRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  TemplateExpressionNode
> = defineRule<Readonly<Record<string, unknown>>, TemplateExpressionNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow subscribing to the same observable multiple times via the async pipe in one template.',
    category: 'template',
    defaultSeverity: 'warn',
    tags: ['angular', 'template', 'performance', 'rxjs'],
    presets: ['recommended', 'strict', 'performance', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'template',
    recommendation:
      'Store the async value once with `@if (... | async; as value)` or a view-model signal.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
    ],
    streamTypes: ['TemplateExpression'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const seen = new Set<string>();

    return {
      streamType: 'TemplateExpression',
      onNode(node: TemplateExpressionNode): void {
        const target = findAsyncExpression(node.expression as unknown as AstNode);
        const key = target ? stringifyExpr(target) : null;
        if (!key) return;

        if (seen.has(key)) {
          const { line, column } = source.locator.location(
            node.sourceSpan.start
          );
          context.report({
            message: `Duplicate async pipe subscriptions for "${key}" can create repeated work and inconsistent loading states.`,
            location: { file: context.filePath, line, column },
            severity: 'warn',
          });
          return;
        }

        seen.add(key);
      },
    };
  },
});
