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
import { asAstNode, getNodeStart, unwrapNode } from '../../../inspection/ast-navigation.js';
import { getClassBody } from '../../../inspection/class-members.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-directive-writable-property';

function isPrivateMember(member: AstNode): boolean {
  if (member.accessibility === 'private') return true;
  const key = unwrapNode(member.key);
  return key?.type === 'PrivateIdentifier' || key?.type === 'PrivateName';
}

function getPropertyName(member: AstNode): string {
  const key = unwrapNode(member.key);
  if (!key) return '(unknown)';
  if (key.type === 'Identifier') return (key.name as string) ?? '(unknown)';
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
  if (key.type === 'PrivateIdentifier' || key.type === 'PrivateName') {
    return `#${(key.name as string) ?? ''}`;
  }
  return '(unknown)';
}

export const noDirectiveWritablePropertyRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow writable non-private properties on Angular components and directives.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'zoneless'],
    presets: [],
    analysisKind: 'syntax',
    recommendation:
      'Mark non-private properties readonly and store state in a signal, or mark them private.',
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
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
          const m = unwrapNode(member);
          if (!m) continue;
          if (m.type !== 'PropertyDefinition' && m.type !== 'AccessorProperty') {
            continue;
          }
          if (m.static || m.readonly || isPrivateMember(m)) continue;

          const name = getPropertyName(m);
          const { line, column } = source.locator.location(getNodeStart(m));
          context.report({
            message: `'${name}' is a writable non-private property; mark it readonly and use a signal, or mark it private.`,
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        }
      },
    };
  },
});
