import type {
  ImportDeclaration,
} from '../../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import { getNodeStart } from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-zonejs-import';

export const noZoneJsImportRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  ImportDeclaration
> = defineRule<Readonly<Record<string, unknown>>, ImportDeclaration>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description: "Disallow importing 'zone.js' in zoneless Angular applications.",
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'zoneless'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax',
    recommendation:
      "Remove `import 'zone.js'` from polyfills; the entry should not load zone.js.",
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['ImportDeclaration'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'ImportDeclaration',
      onNode(node: ImportDeclaration): void {
        const importSource = node.source;
        if (!importSource || typeof importSource.value !== 'string') return;
        if (
          importSource.value !== 'zone.js' &&
          !importSource.value.startsWith('zone.js/')
        ) {
          return;
        }

        const astNode = node as unknown as AstNode;
        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message:
            "Do not import 'zone.js'; remove it from the polyfills entry point of a zoneless application.",
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
