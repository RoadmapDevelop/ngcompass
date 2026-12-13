import type {
  CallExpression,
} from '../../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  getNodeStart,
  getObjectProperty,
  isCalleeNamed,
  isLiteralNullOrUndefined,
  isLiteralTrue,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'toSignal-require-initialValue';

const CODE_EXAMPLE = `// Before:
data = toSignal(this.data$);  // Signal<T | undefined>

// After:
data = toSignal(this.data$, { initialValue: [] });  // Signal<T>`;

function hasStableInitialValue(options: AstNode): boolean {
  const initial = getObjectProperty(options, 'initialValue');
  if (initial && !isLiteralNullOrUndefined(initial.value as AstNode)) {
    return true;
  }

  const sync = getObjectProperty(options, 'requireSync');
  return Boolean(sync && isLiteralTrue(sync.value as AstNode));
}

export const toSignalRequireInitialValueRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Require initialValue or requireSync: true when calling toSignal().',
    category: 'reactivity',
    defaultSeverity: 'warn',
    tags: ['angular', 'rxjs', 'signals'],
    presets: ['strict', 'reactivity', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'syntax',
    recommendation:
      'Pass `{ initialValue }` or `{ requireSync: true }` so the signal has a stable type.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
    streamTypes: ['CallExpression'],
    framework: { id: 'angular', minVersion: '16.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        const astNode = asAstNode(node);
        if (!isCalleeNamed(astNode.callee, 'toSignal')) return;

        const args = Array.isArray(astNode.arguments) ? astNode.arguments : [];
        const options = args[1] ? unwrapNode(args[1]) : null;

        if (
          !options ||
          options.type !== 'ObjectExpression' ||
          !hasStableInitialValue(options)
        ) {
          const { line, column } = source.locator.location(
            getNodeStart(astNode)
          );
          context.report({
            message:
              'toSignal() can emit undefined before the observable produces a value.',
            location: { file: context.filePath, line, column },
            severity: 'warn',
          });
        }
      },
    };
  },
});
