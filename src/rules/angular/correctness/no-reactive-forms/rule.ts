import type {
  NewExpression,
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

const RULE_ID = 'no-reactive-forms';

const REACTIVE_FORM_CONSTRUCTORS: ReadonlySet<string> = new Set([
  'FormControl',
  'FormGroup',
  'FormArray',
  'FormRecord',
  'UntypedFormControl',
  'UntypedFormGroup',
  'UntypedFormArray',
  'UntypedFormRecord',
  'FormBuilder',
  'NonNullableFormBuilder',
  'UntypedFormBuilder',
]);

export const noReactiveFormsRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  NewExpression
> = defineRule<Readonly<Record<string, unknown>>, NewExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow legacy reactive forms constructors in favor of signal forms.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'correctness', 'forms', 'zoneless'],
    presets: ['all'],
    analysisKind: 'syntax',
    recommendation:
      'Use signal forms (form()) instead of FormGroup/FormControl/FormArray/FormBuilder.',
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['NewExpression'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'NewExpression',
      onNode(node: NewExpression): void {
        const astNode = node as unknown as AstNode;
        const callee = unwrapNode(astNode.callee);
        if (!callee || callee.type !== 'Identifier') return;

        const name = callee.name as string;
        if (!REACTIVE_FORM_CONSTRUCTORS.has(name)) return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message: `Avoid ${name}; use signal forms (form()) in a zoneless application — parts of legacy reactive forms are not reactive without zone.js.`,
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
