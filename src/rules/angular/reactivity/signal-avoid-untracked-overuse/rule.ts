import type {
  CallExpression,
} from '../../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  optionalCapability,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  childNodes,
  getCalleeName,
  getNodeStart,
  isCalleeNamed,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'signal-avoid-untracked-overuse';

const CODE_EXAMPLE = `// Acceptable:
effect(() => {
  const value = this.count();
  untracked(() => this.analytics.track(value));
});

// Questionable (review if untracked is needed):
const val = untracked(() => this.count());`;

const RENDER_HOOKS = new Set(['afterRender', 'afterNextRender']);
const RENDER_HOOK_PATTERN = /\bafterNextRender\s*\(|\bafterRender\s*\(/;

function getNodeEnd(node: AstNode): number {
  return (
    (node.end as number | undefined) ??
    (node.span?.end as number | undefined) ??
    getNodeStart(node)
  );
}

function getRenderHookCallbackRange(
  node: AstNode
): readonly [number, number] | undefined {
  if (node.type !== 'CallExpression' || !RENDER_HOOKS.has(getCalleeName(node))) {
    return undefined;
  }
  const callback = unwrapNode(node.arguments?.[0]);
  if (!callback) return undefined;
  const start = getNodeStart(callback);
  const end = getNodeEnd(callback);
  return end > start ? [start, end] : undefined;
}

function collectRenderHookRanges(
  program: AstNode
): ReadonlyArray<readonly [number, number]> {
  const ranges: [number, number][] = [];
  const programBody = program.body;
  const stack: AstNode[] = Array.isArray(programBody)
    ? [...programBody]
    : [program];

  while (stack.length) {
    const node = unwrapNode(stack.pop());
    if (!node) continue;

    const range = getRenderHookCallbackRange(node);
    if (range) ranges.push([range[0], range[1]]);
    for (const child of childNodes(node)) stack.push(child);
  }
  return ranges;
}

function hasRenderHookAncestor(node: AstNode): boolean {
  let parent = node.parent;
  while (parent) {
    if (
      parent.type === 'CallExpression' &&
      RENDER_HOOKS.has(getCalleeName(parent))
    ) {
      return true;
    }
    parent = parent.parent;
  }
  return false;
}

export const signalAvoidUntrackedRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Warn on untracked() calls outside render hooks that can mask stale reactive state.',
    category: 'reactivity',
    defaultSeverity: 'warn',
    tags: ['angular', 'signals'],
    presets: ['strict', 'reactivity', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'syntax',
    recommendation:
      'Remove `untracked()` unless the dependency must be intentionally ignored.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      optionalCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
    framework: { id: 'angular', minVersion: '16.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    let cachedRanges: ReadonlyArray<readonly [number, number]> | undefined;

    const isInsideHook = (node: AstNode): boolean => {
      if (!RENDER_HOOK_PATTERN.test(source.content)) return false;
      if (hasRenderHookAncestor(node)) return true;

      if (cachedRanges === undefined) {
        const program = tsAst?.program as AstNode | undefined;
        cachedRanges = program ? collectRenderHookRanges(program) : [];
      }
      const start = getNodeStart(node);
      return cachedRanges.some(([s, e]) => start >= s && start < e);
    };

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        const astNode = asAstNode(node);
        if (!isCalleeNamed(astNode.callee, 'untracked') || isInsideHook(astNode)) {
          return;
        }
        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message:
            'untracked() hides this read from dependency tracking, which can mask stale reactive state.',
          location: { file: context.filePath, line, column },
          severity: 'warn',
        });
      },
    };
  },
});
