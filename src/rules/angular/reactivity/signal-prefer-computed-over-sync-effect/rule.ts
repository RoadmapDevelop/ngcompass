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
import {
  getNodeStart,
  isCalleeNamed,
} from '../../../inspection/ast-navigation.js';
import {
  findTsCallAtPosition,
  isTypeScriptLibSymbol,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import type { AstNode } from '../../../models/index.js';

const RULE_ID = 'signal-prefer-computed-over-sync-effect';

const CODE_EXAMPLE = `// Before:
logEffect = effect(() => {
  const total = this.price() * this.qty();
  this.total.set(total);
});

// After:
total = computed(() => this.price() * this.qty());`;

const GLOBAL_ASYNC_NAMES = new Set([
  'setTimeout',
  'setInterval',
  'queueMicrotask',
  'requestAnimationFrame',
]);

const PROMISE_INSTANCE_METHODS = new Set(['then', 'catch', 'finally']);
const SIGNAL_WRITE_METHODS = new Set(['set', 'update', 'mutate']);

interface EffectShape {
  readonly hasSignalRead: boolean;
  readonly hasSignalWrite: boolean;
  readonly hasAsync: boolean;
  readonly hasLinkedSignal: boolean;
  readonly firstWrite?: ts.Node;
}

interface AnalysisContext {
  readonly typeChecker: ts.TypeChecker;
  readonly angularTypes: AngularTypeIndex;
}

interface CallHandlers {
  readonly onSignalRead: () => void;
  readonly onSignalWrite: () => void;
  readonly onAsync: () => void;
  readonly onLinkedSignal: () => void;
}

function isSignalTypedCallee(
  id: ts.Identifier,
  ctx: AnalysisContext
): boolean {
  const symbol = ctx.typeChecker.getSymbolAtLocation(id);
  if (!symbol) return false;
  const decl = symbol.valueDeclaration ?? symbol.declarations?.[0];
  if (!decl) return false;
  const type = ctx.typeChecker.getTypeOfSymbolAtLocation(symbol, decl);
  return ctx.angularTypes.isSignal(type);
}

function isPromiseType(type: ts.Type): boolean {
  const symbol = type.aliasSymbol ?? type.symbol;
  if (!symbol || symbol.name !== 'Promise') return false;
  return isTypeScriptLibSymbol(symbol);
}

function isGlobalLibSymbol(
  id: ts.Identifier,
  typeChecker: ts.TypeChecker
): boolean {
  return isTypeScriptLibSymbol(typeChecker.getSymbolAtLocation(id));
}

function classifyCall(
  call: ts.CallExpression,
  ctx: AnalysisContext,
  handlers: CallHandlers
): void {
  if (ts.isPropertyAccessExpression(call.expression)) {
    const method = call.expression.name.text;
    const receiver = call.expression.expression;
    const receiverType = ctx.typeChecker.getTypeAtLocation(receiver);

    if (
      SIGNAL_WRITE_METHODS.has(method) &&
      ctx.angularTypes.isWritableSignal(receiverType)
    ) {
      handlers.onSignalWrite();
      return;
    }

    if (
      method === 'subscribe' &&
      (ctx.angularTypes.isObservable(receiverType) ||
        ctx.angularTypes.isSubjectLike(receiverType))
    ) {
      handlers.onAsync();
      return;
    }

    if (PROMISE_INSTANCE_METHODS.has(method) && isPromiseType(receiverType)) {
      handlers.onAsync();
      return;
    }

    return;
  }

  if (ts.isIdentifier(call.expression)) {
    const name = call.expression.text;

    if (name === 'linkedSignal') {
      handlers.onLinkedSignal();
      return;
    }

    if (
      GLOBAL_ASYNC_NAMES.has(name) &&
      isGlobalLibSymbol(call.expression, ctx.typeChecker)
    ) {
      handlers.onAsync();
      return;
    }

    if (
      call.arguments.length === 0 &&
      isSignalTypedCallee(call.expression, ctx)
    ) {
      handlers.onSignalRead();
    }
  }
}

function analyzeEffectBody(node: ts.Node, ctx: AnalysisContext): EffectShape {
  let hasSignalRead = false;
  let hasSignalWrite = false;
  let hasAsync = false;
  let hasLinkedSignal = false;
  let firstWrite: ts.Node | undefined;

  const visit = (current: ts.Node): void => {
    if (hasAsync && hasLinkedSignal && hasSignalRead && hasSignalWrite) return;

    if (
      current.kind === ts.SyntaxKind.AwaitExpression ||
      current.kind === ts.SyntaxKind.YieldExpression
    ) {
      hasAsync = true;
    }

    if (ts.isCallExpression(current)) {
      classifyCall(current, ctx, {
        onSignalRead: () => {
          hasSignalRead = true;
        },
        onSignalWrite: () => {
          hasSignalWrite = true;
          firstWrite ??= current;
        },
        onAsync: () => {
          hasAsync = true;
        },
        onLinkedSignal: () => {
          hasLinkedSignal = true;
        },
      });
    }

    ts.forEachChild(current, visit);
  };

  visit(node);
  return {
    hasSignalRead,
    hasSignalWrite,
    hasAsync,
    hasLinkedSignal,
    firstWrite,
  };
}

export const signalPreferComputedRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  CallExpression
> = defineRule<Readonly<Record<string, unknown>>, CallExpression>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Prefer computed() over effect() that synchronously derives and writes signal state.',
    category: 'reactivity',
    defaultSeverity: 'warn',
    tags: ['angular', 'signals'],
    presets: ['strict', 'reactivity', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'type-aware',
    recommendation:
      'Replace the write-producing `effect()` with a `computed()` signal.',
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
    const getSourceFile = (): ts.SourceFile | undefined => {
      if (cachedSourceFile === null) {
        cachedSourceFile = resolveSourceFile(source, tsAst);
      }
      return cachedSourceFile;
    };

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        const call = node as unknown as AstNode;
        if (!isCalleeNamed(call.callee, 'effect')) return;

        const typeChecker = typeInfo?.typeChecker;
        const angularTypes = typeInfo?.angularTypes;
        if (!typeChecker || !angularTypes) return;

        const tsCall = findTsCallAtPosition(getSourceFile(), getNodeStart(call));
        if (!tsCall) return;

        const callback = tsCall.arguments[0];
        if (
          !callback ||
          !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
        ) {
          return;
        }

        const shape = analyzeEffectBody(callback.body, {
          typeChecker,
          angularTypes,
        });
        if (!shape.hasSignalRead || !shape.hasSignalWrite) return;
        if (shape.hasAsync || shape.hasLinkedSignal) return;

        const anchor = shape.firstWrite ?? tsCall;
        const { line, column } = source.locator.location(anchor.getStart());
        context.report({
          message:
            'This effect reads reactive values and writes derived state, which adds extra reactive cycles.',
          location: { file: context.filePath, line, column },
          severity: 'warn',
        });
      },
    };
  },
});
