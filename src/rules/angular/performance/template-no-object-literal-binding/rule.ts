import {
  type TemplateExpressionNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_TEMPLATE_AST_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import { asAstNode, childNodes, unwrapNode } from '../../../inspection/ast-navigation.js';
import type { AstNode, MaybeAstNode } from '../../../models/index.js';

const RULE_ID = 'template-no-object-literal-binding';

const CODE_EXAMPLE = `// Before:
<app-child [config]="{ color: 'red', size: 10 }"></app-child>

// After:
childConfig = signal({ color: 'red', size: 10 });
// template: <app-child [config]="childConfig()"></app-child>`;

function hasObjectLiteral(root: MaybeAstNode): boolean {
  const stack: AstNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = unwrapNode(stack.pop()!);
    if (!node) continue;
    if (node.type === 'ObjectExpression') return true;
    for (const child of childNodes(node)) stack.push(child);
  }
  return false;
}

export const templateNoObjectLiteralBindingRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  TemplateExpressionNode
> = defineRule<Readonly<Record<string, unknown>>, TemplateExpressionNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow object literals in template bindings that recreate references every change detection cycle.',
    category: 'performance',
    defaultSeverity: 'warn',
    tags: ['angular', 'performance', 'template'],
    presets: ['recommended', 'strict', 'performance', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'template',
    recommendation:
      'Move the object to a component property, signal, computed value, or pure pipe.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
    ],
    streamTypes: ['TemplateExpression'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'TemplateExpression',
      onNode(node: TemplateExpressionNode): void {
        if (!hasObjectLiteral(asAstNode(node.expression))) return;
        const { line, column } = source.locator.location(node.sourceSpan.start);
        context.report({
          message:
            'Object literals in template bindings create a new reference on every change detection cycle.',
          location: { file: context.filePath, line, column },
          severity: 'warn',
        });
      },
    };
  },
});
