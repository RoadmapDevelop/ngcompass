import type ts from 'typescript';
import {
  type AnyAngularClassNode,
} from '../../../../languages/index.js';
import {
  ANGULAR_TYPE_CHECKER_CAPABILITY,
} from '../../../../frameworks/angular/index.js';
import {
  SOURCE_TEXT_CAPABILITY,
  TYPESCRIPT_AST_CAPABILITY,
  defineRule,
  optionalCapability,
  requireCapability,
  type AngularTypeIndex,
  type RuleDefinition,
} from '../../../../core/index.js';
import {
  childNodes,
  getNodeStart,
  getStaticPropertyName,
  isMemberExpressionLike,
  unwrapNode,
  asAstNode,
} from '../../../inspection/ast-navigation.js';
import {
  getClassBody,
  getConstructorMember,
  getMethodBody,
  isMethodDefinition,
} from '../../../inspection/class-members.js';
import {
  getTsSymbolAtOxcNode,
  resolveSourceFile,
} from '../../../inspection/type-resolution.js';
import type { AstNode, MaybeAstNode } from '../../../models/index.js';

const RULE_ID = 'rxjs-avoid-subject-as-event-bus';

const CODE_EXAMPLE = `// Case A — UI state: replace with signal()
// Before:
private loading$ = new Subject<boolean>();
// After:
loading = signal(false);

// Case B — complex async pipeline: move to a service
// Before (in component):
private search$ = new Subject<string>();
ngOnInit() { this.search$.pipe(debounceTime(300), switchMap(...)).subscribe(...); }
// After:
// SearchService owns search$ and the pipeline; component calls searchSvc.search(term)

// Note: @Input() setter bridges are intentionally exempt:
// @Input() set query(v: string) { this.search$.next(v); }  ← allowed`;

function walkCalls(
  root: AstNode | null | undefined,
  onCall: (call: AstNode) => void
): void {
  if (!root) return;
  const stack: AstNode[] = [root];
  while (stack.length) {
    const node = unwrapNode(stack.pop());
    if (!node) continue;
    if (node.type === 'CallExpression') onCall(node);
    for (const child of childNodes(node)) stack.push(child);
  }
}

function thisPropertyName(node: MaybeAstNode): string | null {
  const member = unwrapNode(node);
  if (!member || !isMemberExpressionLike(member)) return null;
  const receiver = unwrapNode(member.object);
  const propertyName = getStaticPropertyName(member);
  if (!propertyName) return null;
  return receiver?.type === 'ThisExpression' ? propertyName : null;
}

function thisReceiverNameOfMethodCall(
  call: AstNode,
  method: string
): string | null {
  const callee = unwrapNode(call.callee);
  if (!callee || !isMemberExpressionLike(callee)) return null;
  if (getStaticPropertyName(callee) !== method) return null;
  return thisPropertyName(callee.object);
}

function getMemberRoot(member: AstNode): AstNode | null | undefined {
  if (isMethodDefinition(member)) return getMethodBody(member);
  return member.type === 'PropertyDefinition'
    ? (member.value as AstNode | undefined)
    : undefined;
}

function collectTeardownSubjects(classBody: readonly AstNode[]): Set<string> {
  const names = new Set<string>();
  for (const member of classBody) {
    walkCalls(getMemberRoot(member) ?? null, (call) => {
      const callee = unwrapNode(call.callee);
      if (!callee) return;
      const name =
        callee.type === 'Identifier'
          ? (callee.name as string)
          : isMemberExpressionLike(callee)
            ? getStaticPropertyName(callee)
            : '';
      if (name !== 'takeUntil') return;

      const args = Array.isArray(call.arguments) ? call.arguments : [];
      for (const arg of args) {
        const subjectName = thisPropertyName(arg);
        if (subjectName) names.add(subjectName);
      }
    });
  }
  return names;
}

function collectClosingSubjects(classBody: readonly AstNode[]): Set<string> {
  const names = new Set<string>();
  for (const member of classBody) {
    if (!isMethodDefinition(member)) continue;
    if (member.key?.name !== 'ngOnDestroy') continue;
    walkCalls(getMethodBody(member), (call) => {
      const subject = thisReceiverNameOfMethodCall(call, 'complete');
      if (subject) names.add(subject);
    });
  }
  return names;
}

function hasInputDecorator(member: AstNode): boolean {
  const decorators = member.decorators;
  if (!Array.isArray(decorators)) return false;
  for (const dec of decorators) {
    const expr = unwrapNode(dec.expression);
    if (expr?.name === 'Input') return true;
    const callee = unwrapNode(expr?.callee);
    if (callee?.name === 'Input') return true;
  }
  return false;
}

interface TypeCheckEnv {
  readonly typeChecker: ts.TypeChecker;
  readonly angularTypes: AngularTypeIndex;
}

interface EventBusSubjectHit {
  readonly name: string;
  readonly offset: number;
}

function getBridgeMemberRoot(member: AstNode): AstNode | null | undefined {
  if (isMethodDefinition(member)) {
    if (member.kind === 'set' && hasInputDecorator(member)) return member;
    if (member.key?.name === 'ngOnChanges') return getMethodBody(member);
    return null;
  }
  return member.type === 'PropertyDefinition'
    ? (member.value as AstNode | undefined)
    : null;
}

function collectBridgeSubjects(classBody: readonly AstNode[]): Set<string> {
  const names = new Set<string>();
  const collectFrom = (root: AstNode | null | undefined): void => {
    walkCalls(root ?? null, (call) => {
      const subject = thisReceiverNameOfMethodCall(call, 'next');
      if (subject) names.add(subject);
    });
  };

  const ctor = getConstructorMember([...classBody]);
  if (ctor) collectFrom(getMethodBody(ctor));
  for (const member of classBody) {
    collectFrom(getBridgeMemberRoot(member));
  }
  return names;
}

function collectPipedSubjects(classBody: readonly AstNode[]): Set<string> {
  const names = new Set<string>();
  for (const member of classBody) {
    walkCalls(getMemberRoot(member) ?? null, (call) => {
      const subject = thisReceiverNameOfMethodCall(call, 'pipe');
      if (subject) names.add(subject);
    });
  }
  return names;
}

function isSubjectLikeField(
  member: AstNode,
  sourceFile: ts.SourceFile | undefined,
  env: TypeCheckEnv
): boolean {
  const symbol = getTsSymbolAtOxcNode(
    member.key as AstNode,
    sourceFile,
    env.typeChecker
  );
  const decl = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
  if (!symbol || !decl) return false;
  const type = env.typeChecker.getTypeOfSymbolAtLocation(symbol, decl);
  return env.angularTypes.isSubjectLike(type);
}

function collectEventBusSubjects(
  classBody: readonly AstNode[],
  sourceFile: ts.SourceFile | undefined,
  env: TypeCheckEnv
): readonly EventBusSubjectHit[] {
  const exempt = new Set<string>([
    ...collectTeardownSubjects(classBody),
    ...collectBridgeSubjects(classBody),
    ...collectClosingSubjects(classBody),
    ...collectPipedSubjects(classBody),
  ]);

  const hits: EventBusSubjectHit[] = [];
  for (const member of classBody) {
    if (member.type !== 'PropertyDefinition' || member.accessibility === 'public') {
      continue;
    }
    const name = (member.key?.name as string | undefined) ?? '';
    if (!name || exempt.has(name)) continue;
    if (!isSubjectLikeField(member, sourceFile, env)) continue;
    hits.push({ name, offset: getNodeStart(member) });
  }
  return hits;
}

export const rxjsAvoidSubjectRule: RuleDefinition<
  Readonly<Record<string, unknown>>,
  AnyAngularClassNode
> = defineRule<Readonly<Record<string, unknown>>, AnyAngularClassNode>({
  id: RULE_ID,
  meta: {
    id: RULE_ID,
    description:
      'Avoid using private Subject fields as an internal event bus in components.',
    category: 'reactivity',
    defaultSeverity: 'warn',
    tags: ['angular', 'rxjs', 'signals'],
    presets: ['strict', 'reactivity', 'all'],
    presetSeverities: { strict: 'error' },
    analysisKind: 'syntax',
    recommendation:
      'Use `signal()` for component UI state; move complex async pipelines into a service.',
    codeExample: CODE_EXAMPLE,
  },
  requirements: {
    capabilities: [
      requireCapability(SOURCE_TEXT_CAPABILITY),
      requireCapability(TYPESCRIPT_AST_CAPABILITY),
      optionalCapability(ANGULAR_TYPE_CHECKER_CAPABILITY),
    ],
    streamTypes: ['AnyAngularClass'],
    framework: { id: 'angular' },
  },
  create(context) {
    const source = context.capabilities.require(SOURCE_TEXT_CAPABILITY);
    const tsAst = context.capabilities.get(TYPESCRIPT_AST_CAPABILITY);
    const typeInfo = context.capabilities.get(ANGULAR_TYPE_CHECKER_CAPABILITY);
    let cachedSourceFile: ts.SourceFile | undefined | null = null;

    return {
      streamType: 'AnyAngularClass',
      onNode(streamNode: AnyAngularClassNode): void {
        if (
          streamNode.decoratorName !== 'Component' &&
          streamNode.decoratorName !== 'Directive'
        ) {
          return;
        }
        if (!typeInfo?.typeChecker || !typeInfo.angularTypes) return;
        const classBody = getClassBody(asAstNode(streamNode.node));
        if (classBody.length === 0) return;

        if (cachedSourceFile === null) {
          cachedSourceFile = resolveSourceFile(source, tsAst);
        }
        const env: TypeCheckEnv = {
          typeChecker: typeInfo.typeChecker,
          angularTypes: typeInfo.angularTypes,
        };
        for (const hit of collectEventBusSubjects(classBody, cachedSourceFile, env)) {
          const { line, column } = source.locator.location(hit.offset);
          context.report({
            message: `'${hit.name}' is a Subject the class signals into without piping or external exposure — components are easier to follow when local state lives in fields or signals.`,
            location: { file: context.filePath, line, column },
            severity: 'warn',
          });
        }
      },
    };
  },
});
