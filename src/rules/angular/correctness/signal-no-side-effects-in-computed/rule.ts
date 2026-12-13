import ts from 'typescript';
import {
  type CallExpression,
} from '../../../../languages/index.js';
import {
  ANGULAR_TYPE_CHECKER_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  requireCapability,
  type AngularTypeIndex,
  type RuleDefinition,
} from '../../../../core/index.js';
import { asAstNode, getNodeStart, isCalleeNamed } from '../../../inspection/ast-navigation.js';
import {
  findTsCallAtPosition,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';

const RULE_ID = 'signal-no-side-effects-in-computed';
const SIGNAL_WRITE_METHODS: ReadonlySet<string> = new Set([
  'set',
  'update',
  'mutate',
]);
const SUBJECT_EMIT_METHODS: ReadonlySet<string> = new Set([
  'next',
  'complete',
  'error',
]);

const CODE_EXAMPLE = `// Before:
total = computed(() => {
  this.logger.log('computing');  // side effect!
  return this.price() * this.qty();
});

// After:
total = computed(() => this.price() * this.qty());`;

type ViolationKind = 'write' | 'effect';
interface Violation {
  readonly node: ts.Node;
  readonly kind: ViolationKind;
}
interface TypeCheckEnv {
  readonly typeChecker: ts.TypeChecker;
  readonly angularTypes: AngularTypeIndex;
}

function isAssignmentOperator(kind: ts.SyntaxKind): boolean {
  return (
    kind >= ts.SyntaxKind.FirstAssignment &&
    kind <= ts.SyntaxKind.LastAssignment
  );
}

function isPropertyTarget(node: ts.Node): boolean {
  return (
    ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
  );
}

function isFunctionBoundary(node: ts.Node): boolean {
  return (
    ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node) ||
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  );
}

function classifyCall(
  node: ts.CallExpression,
  env: TypeCheckEnv
): Violation | undefined {
  if (!ts.isPropertyAccessExpression(node.expression)) return undefined;
  const method = node.expression.name.text;
  const receiverType = env.typeChecker.getTypeAtLocation(
    node.expression.expression
  );

  if (
    SIGNAL_WRITE_METHODS.has(method) &&
    env.angularTypes.isWritableSignal(receiverType)
  ) {
    return { node, kind: 'write' };
  }
  if (
    SUBJECT_EMIT_METHODS.has(method) &&
    env.angularTypes.isSubjectLike(receiverType)
  ) {
    return { node, kind: 'effect' };
  }
  if (env.angularTypes.isHttpClient(receiverType)) {
    return { node, kind: 'effect' };
  }
  return undefined;
}

function isPropertyWriteExpression(node: ts.Node): boolean {
  if (
    ts.isBinaryExpression(node) &&
    isAssignmentOperator(node.operatorToken.kind)
  ) {
    return isPropertyTarget(node.left);
  }
  if (ts.isPostfixUnaryExpression(node) || ts.isPrefixUnaryExpression(node)) {
    const isIncDec =
      node.operator === ts.SyntaxKind.PlusPlusToken ||
      node.operator === ts.SyntaxKind.MinusMinusToken;
    return isIncDec && isPropertyTarget(node.operand);
  }
  return ts.isDeleteExpression(node) && isPropertyTarget(node.expression);
}

function classifyExpression(
  node: ts.Node,
  env: TypeCheckEnv
): Violation | undefined {
  if (isPropertyWriteExpression(node)) return { node, kind: 'write' };
  if (ts.isCallExpression(node)) return classifyCall(node, env);
  return undefined;
}

function findFirstViolation(
  node: ts.Node,
  env: TypeCheckEnv
): Violation | undefined {
  let found: Violation | undefined;
  const visit = (current: ts.Node): void => {
    if (found) return;
    const direct = classifyExpression(current, env);
    if (direct) {
      found = direct;
      return;
    }
    if (isFunctionBoundary(current)) return;
    ts.forEachChild(current, visit);
  };
  visit(node);
  return found;
}

function findComputedViolation(
  tsCall: ts.CallExpression,
  env: TypeCheckEnv
): Violation | undefined {
  const callback = tsCall.arguments[0];
  if (
    !callback ||
    !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
  ) {
    return undefined;
  }
  return findFirstViolation(callback.body, env);
}

function formatViolationMessage(kind: ViolationKind): string {
  return kind === 'write'
    ? 'computed() writes to state, which can create reactive cycles.'
    : 'computed() contains a side effect, so it is no longer a pure derivation.';
}

export const signalNoSideEffectsInComputedRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Disallow state writes and side effects inside Angular computed() derivations.',
    category: 'correctness',
    defaultSeverity: 'error',
    tags: ['angular', 'signals', 'correctness'],
    presets: ['recommended', 'strict', 'reactivity', 'all'],
    analysisKind: 'type-aware',
    recommendation:
      'Move side effects to an `effect()` or method, and keep `computed()` pure.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      requireCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
    ],
    streamTypes: ['CallExpression'],
    framework: { id: 'angular', minVersion: '16.0' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);
    let cachedSourceFile: ts.SourceFile | undefined | null = null;

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        const call = asAstNode(node);
        if (!isCalleeNamed(call.callee, 'computed')) return;
        if (!typeInfo?.typeChecker || !typeInfo.angularTypes) return;

        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const callStart = getNodeStart(call);
        const tsCall = findTsCallAtPosition(cachedSourceFile, callStart);
        if (!tsCall) return;

        const violation = findComputedViolation(tsCall, {
          typeChecker: typeInfo.typeChecker,
          angularTypes: typeInfo.angularTypes,
        });
        if (!violation) return;

        const { line, column } = source.locator.location(
          violation.node.getStart() || callStart
        );
        context.report({
          message: formatViolationMessage(violation.kind),
          location: { file: context.filePath, line, column },
          severity: 'error',
        });
      },
    };
  },
});
