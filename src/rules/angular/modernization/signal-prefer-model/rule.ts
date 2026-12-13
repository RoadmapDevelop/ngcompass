import type {
  AnyAngularClassNode,
} from '../../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  getNodeStart,
  isMemberExpressionLike,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import { getClassBody } from '../../../inspection/class-members.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'signal-prefer-model';

const CODE_EXAMPLE = `// Before:
@Input() value: string = '';
@Output() valueChange = new EventEmitter<string>();

// After:
value = model('');
// Parent template: <app-input [(value)]="parentValue" />`;

function hasNamedDecorator(member: AstNode, name: string): boolean {
  return (
    Array.isArray(member.decorators) &&
    member.decorators.some((dec) => {
      const expr = unwrapNode(dec.expression ?? dec);
      if (!expr) return false;
      if (expr.type === 'Identifier') return expr.name === name;
      if (expr.type === 'CallExpression') {
        const callee = unwrapNode(expr.callee);
        return callee?.type === 'Identifier' && callee.name === name;
      }
      return false;
    })
  );
}

function hasSignalCall(member: AstNode, name: string): boolean {
  const val = unwrapNode(member.value as AstNode);
  if (!val || val.type !== 'CallExpression') return false;
  const callee = unwrapNode(val.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier') return callee.name === name;
  if (isMemberExpressionLike(callee)) {
    const obj = unwrapNode(callee.object);
    return obj?.type === 'Identifier' && obj.name === name;
  }
  return false;
}

function getMemberName(member: AstNode): string | null {
  const key = unwrapNode(member.key);
  if (!key) return null;
  return key.type === 'Identifier'
    ? (key.name ?? null)
    : key.type === 'Literal'
      ? String(key.value)
      : null;
}

interface TwoWayPairHit {
  readonly base: string;
  readonly outputName: string;
  readonly offset: number;
}

function indexInputOutputMembers(classBody: readonly AstNode[]): {
  readonly inputs: Map<string, AstNode>;
  readonly outputs: Map<string, AstNode>;
} {
  const inputs = new Map<string, AstNode>();
  const outputs = new Map<string, AstNode>();

  for (const member of classBody) {
    const unwrapped = unwrapNode(member);
    if (
      !unwrapped ||
      (unwrapped.type !== 'PropertyDefinition' &&
        unwrapped.type !== 'AccessorProperty')
    ) {
      continue;
    }

    const name = getMemberName(unwrapped);
    if (!name) continue;

    if (hasNamedDecorator(unwrapped, 'Input') || hasSignalCall(unwrapped, 'input')) {
      inputs.set(name, unwrapped);
    }
    if (hasNamedDecorator(unwrapped, 'Output') || hasSignalCall(unwrapped, 'output')) {
      outputs.set(name, unwrapped);
    }
  }
  return { inputs, outputs };
}

function collectTwoWayPairs(
  classNodeWrapper: AnyAngularClassNode
): readonly TwoWayPairHit[] {
  if (
    classNodeWrapper.decoratorName !== 'Component' &&
    classNodeWrapper.decoratorName !== 'Directive'
  ) {
    return [];
  }

  const { inputs, outputs } = indexInputOutputMembers(
    getClassBody(asAstNode(classNodeWrapper.node))
  );
  const hits: TwoWayPairHit[] = [];
  for (const [outputName] of outputs) {
    if (!outputName.endsWith('Change')) continue;
    const base = outputName.slice(0, -6);
    const inputNode = inputs.get(base);
    if (inputNode) {
      hits.push({ base, outputName, offset: getNodeStart(inputNode) });
    }
  }
  return hits;
}

export const signalPreferModelRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Prefer model() over paired input/outputChange two-way binding declarations.',
    category: 'modern-api',
    defaultSeverity: 'warn',
    tags: ['angular', 'signals', 'modern-api'],
    presets: ['strict', 'reactivity', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'syntax',
    recommendation:
      'Replace the `@Input()` / `@Output()Change` pair with `model()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [requireCapability(SOURCE_TEXT_CAPABILITY)],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '17.2' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'AnyAngularClass',
      onNode(classNodeWrapper: AnyAngularClassNode): void {
        for (const hit of collectTwoWayPairs(classNodeWrapper)) {
          const { line, column } = source.locator.location(hit.offset);
          context.report({
            message: `The \`${hit.base}\` / \`${hit.outputName}\` pair implements two-way binding with extra wiring that model() avoids.`,
            location: { file: context.filePath, line, column },
            severity: 'warn',
          });
        }
      },
    };
  },
});
