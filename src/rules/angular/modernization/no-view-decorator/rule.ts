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

const RULE_ID = 'no-view-decorator';
const VIEW_DECORATORS = new Set(['ViewChild', 'ViewChildren']);

interface ViewDecoratorHit {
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

function findViewDecorator(member: AstNode): ViewDecoratorHit | undefined {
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
    if (VIEW_DECORATORS.has(name)) {
      return { decorator: name, offset: getNodeStart(unwrapped) };
    }
  }
  return undefined;
}

function collectViewDecoratorHits(
  classNodeWrapper: AnyAngularClassNode
): readonly ViewDecoratorHit[] {
  if (
    classNodeWrapper.decoratorName !== 'Component' &&
    classNodeWrapper.decoratorName !== 'Directive'
  ) {
    return [];
  }

  const hits: ViewDecoratorHit[] = [];
  for (const member of getClassBody(asAstNode(classNodeWrapper.node))) {
    const hit = findViewDecorator(member);
    if (hit) hits.push(hit);
  }
  return hits;
}

export const noViewDecoratorRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow @ViewChild() and @ViewChildren() decorators in favor of signal queries.',
    category: 'modern-api',
    defaultSeverity: 'error',
    tags: ['angular', 'signals', 'zoneless', 'modern-api'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Replace @ViewChild()/@ViewChildren() with viewChild()/viewChildren().',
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
        for (const hit of collectViewDecoratorHits(classNodeWrapper)) {
          const { line, column } = source.locator.location(hit.offset);
          const replacement =
            hit.decorator === 'ViewChild' ? 'viewChild' : 'viewChildren';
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
