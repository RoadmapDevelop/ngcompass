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

const RULE_ID = 'template-no-unsafe-bindings';

const UNSAFE_BINDINGS: ReadonlyMap<
  string,
  { readonly desc: string; readonly severity: 'error' | 'warn' }
> = new Map([
  [
    '[innerHTML]',
    {
      desc: 'innerHTML directly renders HTML markup and can execute injected scripts',
      severity: 'error',
    },
  ],
  [
    '[outerHTML]',
    {
      desc: 'outerHTML replaces the element with raw HTML and is susceptible to XSS',
      severity: 'error',
    },
  ],
  [
    '[srcdoc]',
    {
      desc: 'srcdoc embeds raw HTML inside an iframe and can execute injected scripts',
      severity: 'error',
    },
  ],
  [
    '[style]',
    {
      desc: 'binding complex expressions to [style] can enable CSS injection',
      severity: 'warn',
    },
  ],
]);

const KNOWN_SAFE_PIPES =
  /\|\s*(safeHtml|safeStyle|safeUrl|safeResourceUrl|sanitize|sanitizeHtml|sanitizeUrl|trustHtml|trustStyle|trustUrl|trustResourceUrl|bypassSecurity)\b/i;
const SANITIZE_METHOD_CALL =
  /\b(getSafeHtml|getSafeUrl|getSafeStyle|getSafeResourceUrl|sanitize|sanitizeHtml|sanitizeUrl|trustHtml|bypassSecurity)\s*\(/i;

function isSanitized(value: string): boolean {
  return KNOWN_SAFE_PIPES.test(value) || SANITIZE_METHOD_CALL.test(value);
}

export const templateNoUnsafeBindingsRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  TemplateAttributeNode
> = defineRule<Readonly<Record<string, unknown>>, TemplateAttributeNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow unsanitized raw HTML or complex style bindings in Angular templates.',
    category: 'security',
    defaultSeverity: 'warn',
    tags: ['angular', 'security', 'xss', 'template'],
    presets: ['recommended', 'strict', 'security', 'all'],
    presetSeverities: {
      recommended: 'error',
      strict: 'error',
      security: 'error',
    },
    analysisKind: 'template',
    recommendation:
      'Sanitize the value before binding, or replace the raw HTML binding with structured template content.',
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
    ],
    streamTypes: ['TemplateAttribute'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'TemplateAttribute',
      onNode(node: TemplateAttributeNode): void {
        const entry = UNSAFE_BINDINGS.get(node.name);
        if (!entry) return;

        const value = node.value ?? '';
        if (isSanitized(value)) return;
        if (node.name === '[style]' && !/[.(|?]/.test(value)) return;

        const { line, column } = source.locator.location(node.sourceSpan.start);
        context.report({
          message: `\`${node.name}\` binds raw content: ${entry.desc}. Unsanitized values can create injection risk.`,
          location: { file: context.filePath, line, column },
          severity: entry.severity,
        });
      },
    };
  },
});
