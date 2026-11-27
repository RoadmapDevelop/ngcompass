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
import { getNodeStart, unwrapNode } from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-changedetectorref';

export const noChangeDetectorRefRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow injecting ChangeDetectorRef in zoneless Angular applications.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'zoneless'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Remove inject(ChangeDetectorRef); rely on signals to update the UI.',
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
        const astNode = node as unknown as AstNode;
        const callee = unwrapNode(astNode.callee);
        if (!callee || callee.type !== 'Identifier' || callee.name !== 'inject') {
          return;
        }

        const args = Array.isArray(astNode.arguments) ? astNode.arguments : [];
        const firstArg = unwrapNode(args[0]);
        if (!firstArg || firstArg.type !== 'Identifier') return;
        if (firstArg.name !== 'ChangeDetectorRef') return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message:
            'Do not inject ChangeDetectorRef; with signals, manual change detection is rarely needed in a zoneless application.',
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
