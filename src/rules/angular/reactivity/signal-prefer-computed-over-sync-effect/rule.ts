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
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import {
  findTsCallAtPosition,
  isTypeScriptLibSymbol,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';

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

type CallKind = 'signal-read' | 'signal-write' | 'async' | 'linked-signal';

interface EffectShape {
  hasSignalRead: boolean;
  hasSignalWrite: boolean;
  hasAsync: boolean;
  hasLinkedSignal: boolean;
  firstWrite?: ts.Node;
}

interface AnalysisContext {
  readonly typeChecker: ts.TypeChecker;
  readonly angularTypes: AngularTypeIndex;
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

function classifyPropertyCall(
  expr: ts.PropertyAccessExpression,
  ctx: AnalysisContext
): CallKind | undefined {
  const method = expr.name.text;
  const receiverType = ctx.typeChecker.getTypeAtLocation(expr.expression);

  if (
    SIGNAL_WRITE_METHODS.has(method) &&
    ctx.angularTypes.isWritableSignal(receiverType)
  ) {
    return 'signal-write';
  }
  if (
    method === 'subscribe' &&
    (ctx.angularTypes.isObservable(receiverType) ||
      ctx.angularTypes.isSubjectLike(receiverType))
  ) {
    return 'async';
  }
  if (PROMISE_INSTANCE_METHODS.has(method) && isPromiseType(receiverType)) {
    return 'async';
  }
  return undefined;
}

function classifyIdentifierCall(
  call: ts.CallExpression,
  id: ts.Identifier,
  ctx: AnalysisContext
): CallKind | undefined {
  if (id.text === 'linkedSignal') return 'linked-signal';
  if (
    GLOBAL_ASYNC_NAMES.has(id.text) &&
    isGlobalLibSymbol(id, ctx.typeChecker)
  ) {
    return 'async';
  }
  if (call.arguments.length === 0 && isSignalTypedCallee(id, ctx)) {
    return 'signal-read';
  }
  return undefined;
}

function classifyCall(
  call: ts.CallExpression,
  ctx: AnalysisContext
): CallKind | undefined {
  if (ts.isPropertyAccessExpression(call.expression)) {
    return classifyPropertyCall(call.expression, ctx);
  }
  if (ts.isIdentifier(call.expression)) {
    return classifyIdentifierCall(call, call.expression, ctx);
  }
  return undefined;
}

function recordCallKind(
  shape: EffectShape,
  kind: CallKind | undefined,
  node: ts.CallExpression
): void {
  if (kind === 'signal-read') shape.hasSignalRead = true;
  else if (kind === 'signal-write') {
    shape.hasSignalWrite = true;
    shape.firstWrite ??= node;
  } else if (kind === 'async') shape.hasAsync = true;
  else if (kind === 'linked-signal') shape.hasLinkedSignal = true;
}

function analyzeEffectBody(node: ts.Node, ctx: AnalysisContext): EffectShape {
  const shape: EffectShape = {
    hasSignalRead: false,
    hasSignalWrite: false,
    hasAsync: false,
    hasLinkedSignal: false,
  };

  const visit = (current: ts.Node): void => {
    if (
      shape.hasAsync &&
      shape.hasLinkedSignal &&
      shape.hasSignalRead &&
      shape.hasSignalWrite
    ) {
      return;
    }
    if (
      current.kind === ts.SyntaxKind.AwaitExpression ||
      current.kind === ts.SyntaxKind.YieldExpression
    ) {
      shape.hasAsync = true;
    }
    if (ts.isCallExpression(current)) {
      recordCallKind(shape, classifyCall(current, ctx), current);
    }
    ts.forEachChild(current, visit);
  };

  visit(node);
  return shape;
}

function findSyncDerivedEffectAnchor(
  tsCall: ts.CallExpression,
  ctx: AnalysisContext
): ts.Node | undefined {
  const callback = tsCall.arguments[0];
  if (
    !callback ||
    !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
  ) {
    return undefined;
  }
  const shape = analyzeEffectBody(callback.body, ctx);
  if (!shape.hasSignalRead || !shape.hasSignalWrite) return undefined;
  if (shape.hasAsync || shape.hasLinkedSignal) return undefined;
  return shape.firstWrite ?? tsCall;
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

    return {
      streamType: 'CallExpression',
      onNode(node: CallExpression): void {
        const call = asAstNode(node);
        if (!isCalleeNamed(call.callee, 'effect')) return;
        if (!typeInfo?.typeChecker || !typeInfo.angularTypes) return;

        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const tsCall = findTsCallAtPosition(cachedSourceFile, getNodeStart(call));
        if (!tsCall) return;

        const anchor = findSyncDerivedEffectAnchor(tsCall, {
          typeChecker: typeInfo.typeChecker,
          angularTypes: typeInfo.angularTypes,
        });
        if (!anchor) return;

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
