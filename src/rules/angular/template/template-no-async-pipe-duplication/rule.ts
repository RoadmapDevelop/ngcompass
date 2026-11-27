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

function stringifyExpr(
  node: AstNode | null | undefined,
  depth = 0
): string | null {
  if (!node || depth > 10) return null;

  if (node.type === 'Identifier') return node.name as string;
  if (node.type === 'ThisExpression') return 'this';
  if (node.type === 'Literal') {
    const v = node.value;
    if (v === null) return 'null';
    if (
      typeof v === 'string' ||
      typeof v === 'number' ||
      typeof v === 'boolean' ||
      typeof v === 'bigint'
    ) {
      return String(v);
    }
    return null;
  }

  if (node.type === 'CallExpression') {
    const callee = stringifyExpr(node.callee, depth + 1);
    const args = (Array.isArray(node.arguments) ? node.arguments : []).map(
      (a) => stringifyExpr(a, depth + 1) ?? '?'
    );
    return `${callee}(${args.join(',')})`;
  }

  if (isMemberExpressionLike(node)) {
    const obj = stringifyExpr(node.object, depth + 1);
    const prop = getStaticPropertyName(node);
    if (obj && prop) return `${obj}.${prop}`;
  }

  if (node.type === 'UnaryExpression') {
    return `${node.operator}${stringifyExpr(node.argument, depth + 1)}`;
  }
  if (node.type === 'ConditionalExpression') {
    return `${stringifyExpr(node.test, depth + 1)}?${stringifyExpr(node.consequent, depth + 1)}:${stringifyExpr(node.alternate, depth + 1)}`;
  }
  if (node.type === 'OptionalExpression' || node.type === 'ChainExpression') {
    return stringifyExpr(node.expression, depth + 1);
  }
  if (
    node.type === 'LogicalExpression' ||
    (node.type === 'BinaryExpression' && node.operator !== '|') ||
    node.type === 'AssignmentExpression'
  ) {
    const left = stringifyExpr(node.left, depth + 1);
    const right = stringifyExpr(node.right, depth + 1);
    if (left && right) return `${left}${node.operator}${right}`;
  }
  if (node.type === 'ArrayExpression') {
    const elements = (node.elements ?? []).map(
      (e) => stringifyExpr(e, depth + 1) ?? '?'
    );
    return `[${elements.join(',')}]`;
  }
  if (node.type === 'ObjectExpression') {
    const props = (node.properties ?? []).map((p) => {
      const key = p.key ? stringifyExpr(p.key, depth + 1) : '?';
      const val = p.value ? stringifyExpr(p.value as AstNode, depth + 1) : '?';
      return `${key}:${val}`;
    });
    return `{${props.join(',')}}`;
  }
  if (node.type === 'TemplateLiteral') return '`tmpl`';

  return null;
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
