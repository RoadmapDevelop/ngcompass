import {
  type AnyAngularClassNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_PROJECT_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  getNodeStart,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import { getClassBody } from '../../../inspection/class-members.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'signal-prefer-input-signal';

const CODE_EXAMPLE = `// Before:
@Input() title: string = '';
@Input() required count!: number;

// After:
title = input('');
count = input.required<number>();`;

interface InputDecoratorHit {
  readonly name: string;
  readonly offset: number;
}

function isInputDecorator(node: AstNode): boolean {
  const expr = unwrapNode(node.expression ?? node);
  if (!expr) return false;
  if (expr.type === 'Identifier') return expr.name === 'Input';
  if (expr.type === 'CallExpression') {
    const callee = unwrapNode(expr.callee);
    return callee?.type === 'Identifier' && callee.name === 'Input';
  }
  return false;
}

function getPropertyName(member: AstNode): string {
  const key = unwrapNode(member.key);
  if (key?.type === 'Identifier') return key.name || '(unknown)';
  if (key?.type === 'Literal') return String(key.value) || '(unknown)';
  return '(unknown)';
}

function findInputDecoratorHit(member: AstNode): InputDecoratorHit | undefined {
  const unwrapped = unwrapNode(member);
  if (
    !unwrapped ||
    (unwrapped.type !== 'PropertyDefinition' &&
      unwrapped.type !== 'AccessorProperty') ||
    !Array.isArray(unwrapped.decorators) ||
    !unwrapped.decorators.some(isInputDecorator)
  ) {
    return undefined;
  }
  return {
    name: getPropertyName(unwrapped),
    offset: getNodeStart(unwrapped),
  };
}

function collectInputDecoratorHits(
  classNodeWrapper: AnyAngularClassNode
): readonly InputDecoratorHit[] {
  if (
    classNodeWrapper.decoratorName !== 'Component' &&
    classNodeWrapper.decoratorName !== 'Directive'
  ) {
    return [];
  }

  const hits: InputDecoratorHit[] = [];
  for (const member of getClassBody(asAstNode(classNodeWrapper.node))) {
    const hit = findInputDecoratorHit(member);
    if (hit) hits.push(hit);
  }
  return hits;
}

function formatInputMessage(name: string, isStandalone: boolean): string {
  const base = `'${name}' uses @Input(), which keeps this input outside Angular's signal graph.`;
  return isStandalone
    ? `${base} Standalone declarations benefit most from signal inputs.`
    : base;
}

export const signalPreferInputSignalRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description: 'Prefer signal input() / input.required() over @Input() decorators.',
    category: 'modern-api',
    defaultSeverity: 'warn',
    tags: ['angular', 'signals', 'modern-api', 'zoneless'],
    presets: ['strict', 'reactivity', 'zoneless', 'all'],
    presetSeverities: { strict: 'error', zoneless: 'error' },
    analysisKind: 'project',
    recommendation:
      'Replace `@Input()` with `input()` or `input.required()`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(ANGULAR_PROJECT_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular', minVersion: '17.1' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const projectInfo = context.capabilities.get(ANGULAR_PROJECT_CAPABILITY);

    return {
      streamType: 'AnyAngularClass',
      onNode(classNodeWrapper: AnyAngularClassNode): void {
        const isStandalone =
          projectInfo?.projectContext?.standaloneComponents?.has(
            context.filePath
          ) ?? false;

        for (const hit of collectInputDecoratorHits(classNodeWrapper)) {
          const { line, column } = source.locator.location(hit.offset);
          context.report({
            message: formatInputMessage(hit.name, isStandalone),
            location: { file: context.filePath, line, column },
            severity: isStandalone ? 'error' : 'warn',
          });
        }
      },
    };
  },
});
