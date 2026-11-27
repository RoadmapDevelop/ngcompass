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

const RULE_ID = 'no-zonejs-testing-functions';

const ZONE_TESTING_FUNCTIONS: ReadonlySet<string> = new Set([
  'fakeAsync',
  'discardPeriodicTasks',
  'flush',
  'flushMicrotasks',
  'resetFakeAsyncZone',
  'tick',
  'waitForAsync',
]);

export const noZoneJsTestingFunctionsRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow zone.js testing helpers (fakeAsync, tick, flush, waitForAsync) in zoneless applications.',
    category: 'testing',
    defaultSeverity: 'error',
    tags: ['angular', 'testing', 'zoneless'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Replace fakeAsync()/tick()/flush()/waitForAsync() with async/await + fixture.whenStable().',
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

        const name = callee.name as string;
        if (!ZONE_TESTING_FUNCTIONS.has(name)) return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message: `Avoid ${name}(); zone.js testing helpers are useless and do not work in a zoneless application.`,
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
