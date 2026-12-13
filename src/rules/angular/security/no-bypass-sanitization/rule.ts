import type {
  CallExpression,
} from '../../../../languages/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  getNodeStart,
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'no-bypass-sanitization';

const BYPASS_METHODS: ReadonlyMap<string, string> = new Map<string, string>([
  ['bypassSecurityTrustHtml', 'HTML'],
  ['bypassSecurityTrustScript', 'Script'],
  ['bypassSecurityTrustStyle', 'Style'],
  ['bypassSecurityTrustUrl', 'URL'],
  ['bypassSecurityTrustResourceUrl', 'Resource URL'],
]);

function getBypassMethodName(node: AstNode): string | null {
  const callee = unwrapNode(node.callee);
  if (!callee) return null;
  if (callee.type === 'Identifier' && callee.name) {
    return BYPASS_METHODS.has(callee.name) ? callee.name : null;
  }
  if (isMemberExpressionLike(callee)) {
    const name = getStaticPropertyName(callee);
    return name && BYPASS_METHODS.has(name) ? name : null;
  }
  return null;
}

export const noBypassSanitizationRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow DomSanitizer.bypassSecurityTrust* calls that disable Angular XSS sanitization.',
    category: 'security',
    defaultSeverity: 'warn',
    tags: ['angular', 'security', 'xss'],
    presets: ['recommended', 'strict', 'security', 'all'],
    presetSeverities: {
      recommended: 'error',
      strict: 'error',
      security: 'error',
    },
    analysisKind: 'syntax',
    recommendation:
      'Use Angular sanitization or a trusted server-side sanitizer instead of `bypassSecurityTrust*`.',
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        const astNode = asAstNode(node);
        const name = getBypassMethodName(astNode);
        if (!name) return;

        const { line, column } = source.locator.location(getNodeStart(astNode));
        context.report({
          message: `\`${name}\` bypasses Angular's ${BYPASS_METHODS.get(name)} sanitization, which can expose unsafe content.`,
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
