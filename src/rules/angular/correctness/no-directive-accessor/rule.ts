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
import { getNodeStart, unwrapNode } from '../../../inspection/ast-navigation.js';
import {
  getClassBody,
  getMethodName,
  isMethodDefinition,
} from '../../../inspection/class-members.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-directive-accessor';

function isPrivateMember(member: AstNode): boolean {
  if (member.accessibility === 'private') return true;
  const key = unwrapNode(member.key);
  return key?.type === 'PrivateIdentifier' || key?.type === 'PrivateName';
}

export const noDirectiveAccessorRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow non-private getters and setters on Angular components and directives.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'zoneless'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Use computed() for UI-bound derived values; mark internal getters/setters private.',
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
          classNodeWrapper.node as unknown as AstNode
        );
        for (const member of classBody) {
          if (!isMethodDefinition(member)) continue;
          if (member.kind !== 'get' && member.kind !== 'set') continue;
          if (isPrivateMember(member)) continue;

          const name = getMethodName(member);
          const { line, column } = source.locator.location(getNodeStart(member));
          context.report({
            message: `'${name}' is a non-private ${member.kind === 'get' ? 'getter' : 'setter'}; use computed() for UI-bound values, or mark it private otherwise.`,
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        }
      },
    };
  },
});
