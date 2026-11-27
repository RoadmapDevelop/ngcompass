import {
  type TemplateAttributeNode,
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

const RULE_ID = 'template-prefer-control-flow';

const LEGACY_DIRECTIVES: ReadonlyMap<string, string> = new Map<string, string>([
  ['*ngIf', '@if'],
  ['*ngFor', '@for'],
  ['*ngSwitch', '@switch'],
  ['[ngSwitch]', '@switch'],
  ['*ngSwitchCase', '@case'],
  ['*ngSwitchDefault', '@default'],
]);

const CODE_EXAMPLE = `// Before:
<div *ngIf="isLoggedIn">Welcome</div>
<li *ngFor="let item of items; trackBy: trackById">{{ item.name }}</li>

// After:
@if (isLoggedIn) { <div>Welcome</div> }
@for (item of items; track item.id) { <li>{{ item.name }}</li> }`;

export const templatePreferControlFlowRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  TemplateAttributeNode
> = defineRule<Readonly<Record<string, unknown>>, TemplateAttributeNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Prefer built-in Angular control flow (@if, @for, @switch) over legacy structural directives.',
    category: 'template',
    defaultSeverity: 'warn',
    tags: ['angular', 'template', 'modernization'],
    presets: ['strict', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'template',
    recommendation:
      'Replace the legacy directive with the matching `@if`, `@for`, or `@switch` block.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
    ],
    streamTypes: ['TemplateAttribute'],
    framework: { id: 'angular', minVersion: '17.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'TemplateAttribute',
      onNode(node: TemplateAttributeNode): void {
        const modern = LEGACY_DIRECTIVES.get(node.name);
        if (!modern) return;

        const { line, column } = source.locator.location(node.sourceSpan.start);
        context.report({
          message: `\`${node.name}\` uses legacy structural directive syntax, so it misses the \`${modern}\` control flow benefits.`,
          location: { file: context.filePath, line, column },
        });
      },
    };
  },
});
