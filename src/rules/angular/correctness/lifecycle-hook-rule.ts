import type {
  AnyAngularClassNode,
} from '../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../core/index.js';
import { asAstNode, getNodeStart } from '../../inspection/ast-navigation.js';
import {
  getClassBody,
  getMethodName,
  isMethodDefinition,
} from '../../inspection/class-members.js';

export interface LifecycleHookRuleConfig {
  readonly id: string;
  readonly hookName: string;
  readonly message: string;
  readonly recommendation: string;
}

function collectLifecycleHookOffsets(
  classNodeWrapper: AnyAngularClassNode,
  hookName: string
): readonly number[] {
  if (
    classNodeWrapper.decoratorName !== 'Component' &&
    classNodeWrapper.decoratorName !== 'Directive'
  ) {
    return [];
  }

  const offsets: number[] = [];
  for (const member of getClassBody(asAstNode(classNodeWrapper.node))) {
    if (!isMethodDefinition(member)) continue;
    if (getMethodName(member) !== hookName) continue;
    offsets.push(getNodeStart(member));
  }
  return offsets;
}

function buildLifecycleHookMeta(config: LifecycleHookRuleConfig) {
  return {
    id: config.id,
    description: `Disallow ${config.hookName} lifecycle hook in zoneless Angular components and directives.`,
    category: 'correctness' as const,
    defaultSeverity: 'error' as const,
    tags: ['angular', 'correctness', 'zoneless', 'lifecycle'],
    presets: ['zoneless', 'all'],
    analysisKind: 'syntax' as const,
    recommendation: config.recommendation,
  };
}

export function defineLifecycleHookRule(
  config: LifecycleHookRuleConfig
): RuleDefinition<Readonly<Record<string, unknown>>, AnyAngularClassNode> {
  return defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
    id: config.id,
    meta: buildLifecycleHookMeta(config),
    requirements: {
      capabilities: [
        requireCapability(SOURCE_TEXT_CAPABILITY),
        requireCapability(TYPESCRIPT_AST_CAPABILITY),
      ],
      streamTypes: ['AnyAngularClass'],
    },
    create(context) {
      const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
      return {
        streamType: 'AnyAngularClass',
        onNode(classNodeWrapper: AnyAngularClassNode): void {
          for (const offset of collectLifecycleHookOffsets(
            classNodeWrapper,
            config.hookName
          )) {
            const { line, column } = source.locator.location(offset);
            context.report({
              message: config.message,
              location: { file: context.filePath, line, column },
              severity: 'error',
            });
          }
        },
      };
    },
  });
}
