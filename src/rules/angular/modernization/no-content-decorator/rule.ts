import type {
  AnyAngularClassNode,
} from '../../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  getNodeStart,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import { getClassBody } from '../../../inspection/class-members.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-content-decorator';
const CONTENT_DECORATORS = new Set(['ContentChild', 'ContentChildren']);

function getDecoratorIdentifierName(node: AstNode): string {
  const expr = unwrapNode(node.expression ?? node);
  if (!expr) return '';
  if (expr.type === 'Identifier') return (expr.name as string) ?? '';
  if (expr.type === 'CallExpression') {
    const callee = unwrapNode(expr.callee);
    if (callee?.type === 'Identifier') return (callee.name as string) ?? '';
  }
  return '';
}

export const noContentDecoratorRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow @ContentChild() and @ContentChildren() decorators in favor of signal queries.',
    category: 'modern-api',
    defaultSeverity: 'error',
    tags: ['angular', 'signals', 'zoneless', 'modern-api'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Replace @ContentChild()/@ContentChildren() with contentChild()/contentChildren().',
  },
  requirements: {
    capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '17.2' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'AnyAngularClass',
      onNode(classNodeWrapper: AnyAngularClassNode): void {
        if (
          classNodeWrapper.decoratorName !== 'Component' &&
          classNodeWrapper.decoratorName !== 'Directive'
        ) {
          return;
        }

        const classBody = getClassBody(
          asAstNode(classNodeWrapper.node)
        );

        for (const member of classBody) {
          const unwrapped = unwrapNode(member);
          if (
            !unwrapped ||
            (unwrapped.type !== 'PropertyDefinition' &&
              unwrapped.type !== 'AccessorProperty') ||
            !Array.isArray(unwrapped.decorators)
          ) {
            continue;
          }

          let matched: string | undefined;
          for (const dec of unwrapped.decorators) {
            const name = getDecoratorIdentifierName(dec);
            if (CONTENT_DECORATORS.has(name)) {
              matched = name;
              break;
            }
          }
          if (!matched) continue;

          const { line, column } = source.locator.location(
            getNodeStart(unwrapped)
          );
          context.report({
            message: `Avoid @${matched}(); use the ${matched === 'ContentChild' ? 'contentChild' : 'contentChildren'}() signal version instead.`,
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        }
      },
    };
  },
});
