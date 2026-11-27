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
import { unwrapNode } from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'template-no-async-pipe';

const CODE_EXAMPLE = `Before:
@Component({
  template: '<div>{{ user$ | async }}</div>'
})
export class UserComponent {
  user$ = this.userService.getUser();
}

After:
@Component({
  template: '<div>{{ user() }}</div>'
})
export class UserComponent {
  user = toSignal(this.userService.getUser());
}`;

function hasAsyncPipe(nodeRaw: AstNode | null | undefined): boolean {
  const node = unwrapNode(nodeRaw);
  if (!node) return false;
  if (node.type === 'BinaryExpression' && node.operator === '|') {
    const right = unwrapNode(node.right);
    if (right?.type === 'Identifier' && right.name === 'async') {
      return true;
    }
    return hasAsyncPipe(node.left);
  }
  return false;
}

export const templateNoAsyncPipeRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  TemplateExpressionNode
> = defineRule<Readonly<Record<string, unknown>>, TemplateExpressionNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow async pipe in templates for zoneless Angular applications; prefer toSignal().',
    category: 'template',
    defaultSeverity: 'error',
    tags: ['angular', 'template', 'zoneless'],
    presets: ['strict', 'zoneless', 'all'],
    analysisKind: 'template',
    recommendation:
      'Avoid using async pipe in templates for zoneless applications; use toSignal() in component instead.',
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
        if (!hasAsyncPipe(node.expression as unknown as AstNode)) return;

        const { line, column } = source.locator.location(node.sourceSpan.start);
        context.report({
          message:
            'Avoid using the async pipe in templates for zoneless applications; convert observables to signals using toSignal() in the component.',
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
