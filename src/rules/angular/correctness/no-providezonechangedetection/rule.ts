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

const RULE_ID = 'no-providezonechangedetection';

export const noProvideZoneChangeDetectionRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow provideZoneChangeDetection() in zoneless Angular bootstrap providers.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'zoneless'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Remove provideZoneChangeDetection() from the bootstrap providers.',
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
        if (!callee || callee.type !== 'Identifier') return;
        if (callee.name !== 'provideZoneChangeDetection') return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message:
            'Do not use provideZoneChangeDetection(); use provideExperimentalZonelessChangeDetection() (or remove it once stable) in a zoneless application.',
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
