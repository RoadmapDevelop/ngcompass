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

interface ContentDecoratorHit {
  readonly decorator: string;
  readonly offset: number;
}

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

function findContentDecorator(member: AstNode): ContentDecoratorHit | undefined {
  const unwrapped = unwrapNode(member);
  if (
    !unwrapped ||
    (unwrapped.type !== 'PropertyDefinition' &&
      unwrapped.type !== 'AccessorProperty') ||
    !Array.isArray(unwrapped.decorators)
  ) {
    return undefined;
  }

  for (const dec of unwrapped.decorators) {
    const name = getDecoratorIdentifierName(dec);
    if (CONTENT_DECORATORS.has(name)) {
      return { decorator: name, offset: getNodeStart(unwrapped) };
    }
  }
  return undefined;
}

function collectContentDecoratorHits(
  classNodeWrapper: AnyAngularClassNode
): readonly ContentDecoratorHit[] {
  if (
    classNodeWrapper.decoratorName !== 'Component' &&
    classNodeWrapper.decoratorName !== 'Directive'
  ) {
    return [];
  }

  const hits: ContentDecoratorHit[] = [];
  for (const member of getClassBody(asAstNode(classNodeWrapper.node))) {
    const hit = findContentDecorator(member);
    if (hit) hits.push(hit);
  }
  return hits;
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
        for (const hit of collectContentDecoratorHits(classNodeWrapper)) {
          const { line, column } = source.locator.location(hit.offset);
          const replacement =
            hit.decorator === 'ContentChild'
              ? 'contentChild'
              : 'contentChildren';
          context.report({
            message: `Avoid @${hit.decorator}(); use the ${replacement}() signal version instead.`,
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        }
      },
    };
  },
});
