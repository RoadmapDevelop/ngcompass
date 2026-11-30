import ts from 'typescript';
import {
  type TemplateExpressionNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_PROJECT_CAPABILITY,
  ANGULAR_TEMPLATE_AST_CAPABILITY,
  ANGULAR_TYPE_CHECKER_CAPABILITY,
  type AngularProjectArtifact,
  type AngularTypeCheckerArtifact,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  defineRule,
  requireCapability,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  childNodes,
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import type { AstNode, MaybeAstNode } from '../../../models/index.js';

const RULE_ID = 'template-no-call-expression';

const ALLOWED_FREE_CALL_NAMES: ReadonlySet<string> = new Set([
  'translate',
  '$localize',
  '$any',
]);

const ALLOWED_MEMBER_CALL_NAMES: ReadonlySet<string> = new Set([
  'slice',
  'toString',
  'toFixed',
  'toUpperCase',
  'toLowerCase',
  'trim',
  'join',
  'includes',
  'indexOf',
  'startsWith',
  'endsWith',
  'charAt',
  'substring',
  'replace',
  'split',
  'concat',
  'toISOString',
  'toLocaleDateString',
  'toLocaleTimeString',
  'toLocaleString',
]);

const CODE_EXAMPLE = `// Before:
<div>{{ getLabel(item) }}</div>

// After (option A - pipe):
<div>{{ item | labelPipe }}</div>

// After (option B - signal):
label = computed(() => this.getLabel(this.item()));`;

function isCallExpressionLike(node: MaybeAstNode): boolean {
  const unwrapped = unwrapNode(node);
  return (
    !!unwrapped &&
    (unwrapped.type === 'CallExpression' ||
      unwrapped.type === 'OptionalCallExpression')
  );
}

function getCallArguments(node: MaybeAstNode): AstNode[] {
  const unwrapped = unwrapNode(node);
  return Array.isArray(unwrapped?.arguments) ? unwrapped.arguments : [];
}

function getCallName(node: MaybeAstNode): string {
  const unwrapped = unwrapNode(node);
  if (!unwrapped) return '';
  const callee = unwrapNode(unwrapped.callee);
  if (!callee) return '';
  if (callee.type === 'Identifier') return (callee.name as string) ?? '';
  if (isMemberExpressionLike(callee)) return getStaticPropertyName(callee);
  return '';
}

function isAllowedCall(node: MaybeAstNode): boolean {
  const unwrapped = unwrapNode(node);
  if (!unwrapped || !isCallExpressionLike(unwrapped)) return false;
  const callee = unwrapNode(unwrapped.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier') {
    return ALLOWED_FREE_CALL_NAMES.has(callee.name as string);
  }
  if (!isMemberExpressionLike(callee)) return false;
  const methodName = getStaticPropertyName(callee);
  return !!methodName && ALLOWED_MEMBER_CALL_NAMES.has(methodName);
}

function resolveComponentMemberType(
  name: string,
  componentPath: string,
  typeChecker: ts.TypeChecker
): ts.Type | undefined {
  const program = (
    typeChecker as ts.TypeChecker & { getProgram?: () => ts.Program }
  ).getProgram?.();
  const sourceFile = program?.getSourceFile(componentPath);
  if (!sourceFile) return undefined;

  const classDecl = sourceFile.statements.find(ts.isClassDeclaration);
  if (!classDecl) return undefined;

  const classType = typeChecker.getTypeAtLocation(classDecl);
  const member = typeChecker.getPropertyOfType(classType, name);
  if (!member) return undefined;

  const declaration = member.valueDeclaration ?? member.declarations?.[0];
  if (!declaration) return undefined;

  return typeChecker.getTypeOfSymbolAtLocation(member, declaration);
}

function isSignalRead(
  name: string,
  projectArtifact: AngularProjectArtifact | undefined,
  typeInfo: AngularTypeCheckerArtifact | undefined
): boolean {
  const crossRef = projectArtifact?.crossRef;
  if (crossRef?.signalMembers?.has(name)) return true;

  if (!typeInfo?.typeChecker || !typeInfo.angularTypes || !crossRef?.componentPath) {
    return false;
  }

  const memberType = resolveComponentMemberType(
    name,
    crossRef.componentPath,
    typeInfo.typeChecker
  );
  return memberType ? typeInfo.angularTypes.isSignal(memberType) : false;
}

function isFlaggedCallNode(
  node: AstNode,
  projectArtifact: AngularProjectArtifact | undefined,
  typeInfo: AngularTypeCheckerArtifact | undefined
): boolean {
  if (!isCallExpressionLike(node) || isAllowedCall(node)) return false;
  if (getCallArguments(node).length > 0) return true;
  const name = getCallName(node);
  return !!name && !isSignalRead(name, projectArtifact, typeInfo);
}

function hasFlaggedCallExpression(
  root: MaybeAstNode,
  projectArtifact: AngularProjectArtifact | undefined,
  typeInfo: AngularTypeCheckerArtifact | undefined
): boolean {
  const stack: AstNode[] = root ? [root] : [];

  while (stack.length > 0) {
    const node = unwrapNode(stack.pop()!);
    if (!node) continue;
    if (isFlaggedCallNode(node, projectArtifact, typeInfo)) return true;

    for (const child of childNodes(node)) {
      stack.push(child);
    }
  }
  return false;
}

export const templateNoCallExpressionRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  TemplateExpressionNode
> = defineRule<Readonly<Record<string, unknown>>, TemplateExpressionNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow non-signal method calls in Angular template expressions that execute on every change detection cycle.',
    category: 'performance',
    defaultSeverity: 'error',
    tags: ['angular', 'performance', 'template'],
    presets: ['recommended', 'strict', 'performance', 'all'],
    analysisKind: 'type-aware',
    recommendation:
      'Move the value to a pipe, computed signal, or cached component property.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(ANGULAR_TEMPLATE_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
      requireCapability(ANGULAR_PROJECT_CAPABILITY),
    ],
    streamTypes: ['TemplateExpression'],
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const projectArtifact = context.capabilities.get(ANGULAR_PROJECT_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);

    return {
      streamType: 'TemplateExpression',
      onNode(node: TemplateExpressionNode): void {
        const expression = asAstNode(node.expression);
        if (!hasFlaggedCallExpression(expression, projectArtifact, typeInfo)) {
          return;
        }
        const { line, column } = source.locator.location(node.sourceSpan.start);
        context.report({
          message:
            'Template method calls run on every change detection cycle and can make rendering slower.',
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
