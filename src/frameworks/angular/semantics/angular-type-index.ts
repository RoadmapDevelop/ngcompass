import ts from 'typescript';
import type { AngularTypeIndex } from '../../../core/index.js';

const SIGNAL_TYPE_NAMES = new Set([
  'Signal',
  'WritableSignal',
  'InputSignal',
  'ModelSignal',
  'OutputEmitterRef',
]);
const WRITABLE_SIGNAL_TYPE_NAMES = new Set([
  'WritableSignal',
  'InputSignal',
  'ModelSignal',
]);
const SUBJECT_TYPE_NAMES = new Set([
  'Subject',
  'BehaviorSubject',
  'ReplaySubject',
  'AsyncSubject',
]);

type OriginCache = WeakMap<ts.Symbol, boolean>;

function checkCachedPackageOrigin(
  originCaches: Map<string, OriginCache>,
  symbol: ts.Symbol | undefined,
  packageName: string
): boolean {
  if (!symbol) return false;
  let cache = originCaches.get(packageName);
  if (!cache) {
    cache = new WeakMap();
    originCaches.set(packageName, cache);
  }
  const cached = cache.get(symbol);
  if (cached !== undefined) return cached;

  const resolved = resolveSymbolOrigin(symbol, packageName);
  cache.set(symbol, resolved);
  return resolved;
}

function matchesPackageType(
  originCaches: Map<string, OriginCache>,
  type: ts.Type | undefined,
  matcher: { readonly names: string | ReadonlySet<string>; readonly pkg: string }
): boolean {
  if (!type) return false;
  const symbol = type.aliasSymbol ?? type.symbol;
  if (!symbol) return false;
  const nameMatches =
    typeof matcher.names === 'string'
      ? symbol.name === matcher.names
      : matcher.names.has(symbol.name);
  return nameMatches && checkCachedPackageOrigin(originCaches, symbol, matcher.pkg);
}

export function createAngularTypeIndex(
  program: ts.Program | undefined
): AngularTypeIndex {
  if (!program) return NULL_INDEX;

  const originCaches = new Map<string, OriginCache>();
  const isFromPackage = (
    symbol: ts.Symbol | undefined,
    packageName: string
  ): boolean => checkCachedPackageOrigin(originCaches, symbol, packageName);
  const match = (
    type: ts.Type | undefined,
    names: string | ReadonlySet<string>,
    pkg: string
  ): boolean => matchesPackageType(originCaches, type, { names, pkg });

  return {
    isFromPackage,
    isFromAngularCore: (symbol) => isFromPackage(symbol, '@angular/core'),
    isSignal: (type) => match(type, SIGNAL_TYPE_NAMES, '@angular/core'),
    isWritableSignal: (type) =>
      match(type, WRITABLE_SIGNAL_TYPE_NAMES, '@angular/core'),
    isObservable: (type) => match(type, 'Observable', 'rxjs'),
    isSubjectLike: (type) => match(type, SUBJECT_TYPE_NAMES, 'rxjs'),
    isHttpClient: (type) => match(type, 'HttpClient', '@angular/common'),
    isInjectionToken: (type) => match(type, 'InjectionToken', '@angular/core'),
    isEventEmitter: (type) => match(type, 'EventEmitter', '@angular/core'),
    isChangeDetectorRef: (type) =>
      match(type, 'ChangeDetectorRef', '@angular/core'),
    isInjectableClass: (symbol) =>
      symbol !== undefined &&
      (hasInjectableDecorator(symbol) || isFromAnyAngularPackage(symbol)),
  };
}

const PATH_RE = /\\/g;

function resolveSymbolOrigin(symbol: ts.Symbol, packageName: string): boolean {
  const declarations = symbol.getDeclarations();
  if (!declarations || declarations.length === 0) return false;

  const needle = `/node_modules/${packageName}/`;
  for (const decl of declarations) {
    const fileName = decl.getSourceFile().fileName.replace(PATH_RE, '/');
    if (fileName.includes(needle)) return true;
  }
  return false;
}

function isFromAnyAngularPackage(symbol: ts.Symbol): boolean {
  const declarations = symbol.getDeclarations();
  if (!declarations || declarations.length === 0) return false;

  for (const decl of declarations) {
    const fileName = decl.getSourceFile().fileName.replace(PATH_RE, '/');
    if (fileName.includes('/node_modules/@angular/')) return true;
  }
  return false;
}

function hasInjectableDecorator(symbol: ts.Symbol): boolean {
  const decl = symbol.getDeclarations()?.[0];
  if (!decl || !ts.isClassDeclaration(decl)) return false;
  if (!ts.canHaveDecorators(decl)) return false;

  const decorators = ts.getDecorators(decl);
  if (!decorators) return false;

  for (const dec of decorators) {
    const expr = dec.expression;
    const identifier = ts.isCallExpression(expr) ? expr.expression : expr;
    if (ts.isIdentifier(identifier) && identifier.text === 'Injectable')
      return true;
  }
  return false;
}

const NULL_INDEX: AngularTypeIndex = {
  isFromPackage: () => false,
  isFromAngularCore: () => false,
  isSignal: () => false,
  isWritableSignal: () => false,
  isObservable: () => false,
  isSubjectLike: () => false,
  isHttpClient: () => false,
  isInjectionToken: () => false,
  isEventEmitter: () => false,
  isChangeDetectorRef: () => false,
  isInjectableClass: () => false,
};
