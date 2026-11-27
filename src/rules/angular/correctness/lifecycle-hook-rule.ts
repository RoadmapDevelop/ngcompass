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
import { getNodeStart } from '../../inspection/ast-navigation.js';
import {
  getClassBody,
  getMethodName,
  isMethodDefinition,
} from '../../inspection/class-members.js';
import type { AstNode } from '../../models/index.js';

export interface LifecycleHookRuleConfig {
  readonly id: string;
  readonly hookName: string;
  readonly message: string;
  readonly recommendation: string;
}

export function defineLifecycleHookRule(
  config: LifecycleHookRuleConfig
): RuleDefinition<Readonly<Record<string, unknown>>, AnyAngularClassNode> {
  return defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
    id: config.id,
    meta: {
      id: config.id,
      description: `Disallow ${config.hookName} lifecycle hook in zoneless Angular components and directives.`,
      category: 'correctness',
      defaultSeverity: 'error',
      tags: ['angular', 'correctness', 'zoneless', 'lifecycle'],
      presets: ['zoneless', 'all'],
      analysisKind: 'syntax',
      recommendation: config.recommendation,
    },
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
          if (
            classNodeWrapper.decoratorName !== 'Component' &&
            classNodeWrapper.decoratorName !== 'Directive'
          ) {
            return;
          }

          const classBody = getClassBody(
            classNodeWrapper.node as unknown as AstNode
          );
          for (const member of classBody) {
            if (!isMethodDefinition(member)) continue;
            if (getMethodName(member) !== config.hookName) continue;

            const { line, column } = source.locator.location(
              getNodeStart(member)
            );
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
