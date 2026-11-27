import {
  walkProgram,
  type CallExpression,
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
} from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-ngzone-testing';
const SPEC_FILE_RE = /\.(spec|test)\.(ts|tsx)$/i;

export const noNgZoneTestingRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description: 'Disallow fixture.ngZone access in zoneless Angular tests.',
    category: 'testing',
    defaultSeverity: 'error',
    tags: ['angular', 'testing', 'zoneless'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Remove fixture.ngZone usage; it is null in a zoneless application.',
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
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    let scanned = false;

    return {
      streamType: 'CallExpression',
      onNode(): void {
        if (!isSpec || scanned) return;
        scanned = true;
        if (!tsAst?.program) return;

        walkProgram(tsAst.program as unknown as { type: string }, (rawNode) => {
          const n = rawNode as AstNode;
          if (!isMemberExpressionLike(n)) return;
          if (getStaticPropertyName(n) !== 'ngZone') return;

          const { line, column } = source.locator.location(getNodeStart(n));
          context.report({
            message:
              'Avoid fixture.ngZone in tests; it is useless and null in a zoneless application.',
            location: { file: context.filePath, line, column },
            severity: 'error',
          });
        });
      },
    };
  },
});
