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
  getNodeStart,
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
} from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-detectchanges-testing';
const SPEC_FILE_RE = /\.(spec|test)\.(ts|tsx)$/i;

export const noDetectChangesTestingRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow fixture.detectChanges() in zoneless Angular tests; prefer await fixture.whenStable().',
    category: 'testing',
    defaultSeverity: 'error',
    tags: ['angular', 'testing', 'zoneless'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Replace fixture.detectChanges() with `await fixture.whenStable()`.',
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
  },
  create(context) {
    const isSpec = SPEC_FILE_RE.test(context.filePath);
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        if (!isSpec) return;

        const astNode = node as unknown as AstNode;
        const callee = unwrapNode(astNode.callee);
        if (!isMemberExpressionLike(callee)) return;
        if (getStaticPropertyName(callee) !== 'detectChanges') return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message:
            'Avoid fixture.detectChanges() in tests; use await fixture.whenStable() in a zoneless application.',
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
