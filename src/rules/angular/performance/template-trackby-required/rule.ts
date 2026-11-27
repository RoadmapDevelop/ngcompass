import {
  type TemplateAnalysis,
  type TemplateAttributeNode,
  type TemplateBlockNode,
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

const RULE_ID = 'template-trackby-required';
const NGFOR_MESSAGE =
  '*ngFor without trackBy can recreate DOM nodes unnecessarily when list items change.';
const ATFOR_MESSAGE =
  '@for without a track expression can recreate DOM nodes unnecessarily when list items change.';

const CODE_EXAMPLE = `// Before:
<div *ngFor="let item of items">{{ item.name }}</div>

// After:
<div *ngFor="let item of items; trackBy: trackById">{{ item.name }}</div>

// Or with @for (Angular 17+):
@for (item of items; track item.id) {
  <div>{{ item.name }}</div>
}`;

function hasNonEmptyTrackBy(microsyntax: string): boolean {
  const match = microsyntax.match(/\btrackBy\s*:\s*([^;]+?)\s*(?:;|$)/);
  return !!match?.[1]?.trim();
}

function hasNonEmptyForTrack(node: TemplateBlockNode): boolean {
  return node.parameters.some((param) => {
    const expression = param.expression?.trim() ?? '';
    if (!expression || !/^track\b/.test(expression)) return false;
    return expression.replace(/^track\b/, '').trim().length > 0;
  });
}

export const templateTrackByRequiredRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  TemplateAnalysis
> = defineRule<Readonly<Record<string, unknown>>, TemplateAnalysis>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description: 'Require trackBy on *ngFor and track on @for template loops.',
    category: 'performance',
    defaultSeverity: 'error',
    tags: ['angular', 'performance', 'template'],
    presets: ['recommended', 'strict', 'performance', 'all'],
    analysisKind: 'template',
    recommendation:
      'Add `trackBy` to `*ngFor`, or use `track` when migrating to `@for`.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
    ],
    streamTypes: ['Template'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    const reportNode = (
      node: TemplateAttributeNode | TemplateBlockNode,
      message: string
    ): void => {
      const { line, column } = source.locator.location(node.sourceSpan.start);
      context.report({
        message,
        location: { file: context.filePath, line, column },
        severity: 'error',
      });
    };

    return {
      streamType: 'Template',
      onNode(analysis: TemplateAnalysis): void {
        for (const node of analysis.attributes) {
          if (node.name === '*ngFor' && !hasNonEmptyTrackBy(node.value ?? '')) {
            reportNode(node, NGFOR_MESSAGE);
          }
        }
        for (const node of analysis.blocks) {
          if (node.name === 'for' && !hasNonEmptyForTrack(node)) {
            reportNode(node, ATFOR_MESSAGE);
          }
        }
      },
    };
  },
});
