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

const RULE_ID = 'spec-no-focused-test';

const FOCUSED_MAP: Readonly<Record<string, string>> = {
  fdescribe: 'describe',
  fit: 'it',
  'describe.only': 'describe',
  'it.only': 'it',
  'test.only': 'test',
  'context.only': 'context',
  xdescribe: 'describe',
  xit: 'it',
  xtest: 'test',
  xcontext: 'context',
};

const FOCUSED_NAMES: ReadonlySet<string> = new Set(Object.keys(FOCUSED_MAP));
const SKIPPED_NAMES: ReadonlySet<string> = new Set([
  'xdescribe',
  'xit',
  'xtest',
  'xcontext',
]);

const CODE_EXAMPLE = `// Before (focused — skips all other tests):
fdescribe('MyComponent', () => {
  fit('should render', () => { ... });
});

// Before (disabled — easily forgotten):
xdescribe('MyComponent', () => {
  xit('should render', () => { ... });
});

// After:
describe('MyComponent', () => {
  it('should render', () => { ... });
});`;

function getIdentifierName(node: AstNode): string | null {
  return node.type === 'Identifier' ? ((node.name as string) ?? null) : null;
}

function getMemberExpressionName(node: AstNode): string | null {
  if (
    node.type === 'MemberExpression' ||
    node.type === 'StaticMemberExpression' ||
    node.type === 'OptionalMemberExpression'
  ) {
    const obj = unwrapNode(node.object as AstNode);
    const prop = ((node.property as AstNode)?.name as string) ?? '';
    const objName =
      ((obj?.type === 'Identifier' ? obj.name : '') as string) ?? '';
    return objName ? `${objName}.${prop}` : null;
  }
  return null;
}

function getFocusedName(callee: AstNode): string | null {
  const name = getIdentifierName(callee) || getMemberExpressionName(callee);
  return name && FOCUSED_NAMES.has(name) ? name : null;
}

function isSpecFile(filePath: string): boolean {
  return filePath.endsWith('.spec.ts') || filePath.endsWith('.test.ts');
}

export const specNoFocusedTestRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow focused (fdescribe/fit/.only) or disabled (xdescribe/xit/pending) test helpers.',
    category: 'testing',
    defaultSeverity: 'error',
    tags: ['testing', 'ci'],
    presets: ['recommended', 'strict', 'all'],
    analysisKind: 'syntax',
    recommendation:
      'Replace focused or disabled test helpers with normal `describe` and `it` calls.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
    dependencyType: 'spec',
  },
  create(context) {
    const isSpec = isSpecFile(context.filePath);
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        if (!isSpec) return;

        const astNode = node as unknown as AstNode;
        const callee = unwrapNode(astNode.callee);
        if (!callee) return;

        const focusedName = getFocusedName(callee);
        if (!focusedName) {
          if (getIdentifierName(callee) === 'pending') {
            const { line, column } = source.locator.location(
              getNodeStart(astNode)
            );
            context.report({
              message:
                '`pending()` disables the test body, so the committed suite can miss coverage.',
              location: { file: context.filePath, line, column },
              severity: 'error',
            });
          }
          return;
        }

        const { line, column } = source.locator.location(getNodeStart(astNode));
        const message = SKIPPED_NAMES.has(focusedName)
          ? `\`${focusedName}\` disables a test that may be forgotten.`
          : `\`${focusedName}\` is a focused test helper that can skip the rest of the suite in CI.`;

        context.report({
          message,
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
