---
name: rule-authoring-guidelines
description: >-
  Enforces NgCompass's semantic, non-heuristic rule-authoring standards:
  anti-slop gate, evidence hierarchy, two-stage Oxc-to-TypeChecker pattern,
  symbol/alias verification, binding-level dataflow, scope boundaries,
  diagnostic craftsmanship, and the 4 mandatory anti-heuristic test fixtures.
  Use whenever creating, auditing, or refactoring any NgCompass analysis rule.
---

# NgCompass Rule Authoring Guidelines

Authoritative reference: `docs/guides/rule-authoring-guidelines.md` (companion to `GUIDELINES.md` §7–§8 and `.agents/skills/rule-migration-and-authoring/SKILL.md`).

> **Core philosophy:** Match syntax to find candidates; verify semantics to emit diagnostics. Prefer silence over noisy false positives.

## 1. Anti-Slop Gate (Before Coding)

1. **One crisp invariant:** State in one sentence the exact runtime bug, memory leak, XSS vector, hydration mismatch, performance regression, or migration hazard prevented.
2. **Do not clone `tsc`, `ngtsc`, Oxlint, or ESLint:** Focus on Angular-aware semantic, template, reactivity, SSR, zoneless, and architecture checks.
3. **Version-gate accurately:** Set exact `requirements.framework` bounds (`minVersion`, `maxVersion`) for Angular APIs (`takeUntilDestroyed` 16.0, `@for`/`@if` 17.0, `model()` 17.2, `linkedSignal()` 19.0).

## 2. Evidence Hierarchy

Use the **cheapest exact source of truth** that proves the invariant:

1. **Syntax AST** (`TYPESCRIPT_AST_CAPABILITY` / `STYLE_AST_CAPABILITY`) — syntactic forms & fast pre-filtering only.
2. **Import Binding Table** — file-scoped map from `ImportDeclaration` AST nodes (never regex) for aliased/shadowed imports in syntax rules.
3. **Template AST** (`ANGULAR_TEMPLATE_AST_CAPABILITY`) — structured template nodes, bindings, pipes, control-flow blocks.
4. **Type & Symbol Semantics** (`ANGULAR_TYPE_CHECKER_CAPABILITY`: `ts.TypeChecker` + `AngularTypeIndex`) — receiver types, package origin, DOM/TS lib globals.
5. **Intra-procedural Dataflow** — binding-level teardown/guard tracking within a method or class.
6. **Project / Cross-file Graph** (`ANGULAR_PROJECT_CAPABILITY`, `ANGULAR_COMPONENT_GRAPH_CAPABILITY`) — component ↔ template and module/service graphs.
7. **Heuristic (last resort)** — `confidence: 'low' | 'medium'`, advisory severity only, excluded from `error` in `strict`/`recommended`.

## 3. Semantic Accuracy (Anti-Heuristic Rules)

- **Never guess from names/prefixes/suffixes:** Do not infer `HttpClient`, `Observable`, `@Injectable`, or XSS safety from property names (`http`), method prefixes (`get*`, `fetch*`), class suffixes (`*Service`), trailing `$`, or pipe-name lists. Ask `ts.TypeChecker` + `AngularTypeIndex`.
- **Two-stage pattern:** Stage 1 = O(1) Oxc AST pre-filter; Stage 2 = map only matching candidates via `findTsNodeAtPosition` and verify with `TypeChecker` / `AngularTypeIndex`.
- **Never regex-scrape code or templates:** No regexes on `sourceText`, imports, `*ngFor`/`@for`, or template attribute strings. Enhance the shared template provider if a structured field is missing.
- **Verify symbol origin & unwrap aliases:** Resolve `ts.SymbolFlags.Alias` via `typeChecker.getAliasedSymbol(symbol)` and verify package/lib origin (`isFromPackage`, `isDomLibSymbol`, `isTypeScriptLibSymbol`).
- **Unwrap wrappers & walk hierarchies:** Unwrap `ParenthesizedExpression`, `TSAsExpression`, `TSNonNullExpression`, `TSSatisfiesExpression`, `TSInstantiationExpression`, `ChainExpression`, plus `UnionType`, `IntersectionType`, type aliases, and `getBaseTypes()`.
- **Binding-level dataflow, never file-wide booleans:** Track the specific subscription/binding or dominating SSR guard (`isPlatformBrowser` / `isPlatformServer` from `@angular/common`) rather than suppressing an entire file because any `.unsubscribe()` exists.

## 4. Traversal, Scope & Safety Discipline

- **Respect scope boundaries:** Explicitly handle nested `ArrowFunction`, `FunctionExpression`, `FunctionDeclaration`, `MethodDeclaration`, accessors, and inner classes (e.g., an event callback inside `computed()` does not run synchronously).
- **Never re-parse or detach `ts.SourceFile`:** Never call `ts.createSourceFile(...)` or `parseSync(...)` inside rules; use the program-bound `ts.SourceFile` from capabilities.
- **Cover full TS & Angular syntax:** `?.`, `!`, `as`/`satisfies`, `#private`, parameter properties, standalone + NgModule, decorators + signal APIs (`input()`, `output()`, `model()`, `viewChild()`), inline `template` + `templateUrl`, `@if`/`@for` + `*ngIf`/`*ngFor`.
- **No broad `try { ... } catch {}`:** Write narrow precondition checks and let real analyzer invariant bugs surface in tests.

## 5. Diagnostic Craft, Structure & Hot-Path Performance

- **Exact span & zero duplicates:** Report on the narrowest offending AST node, emit deterministically in source order, and use `relatedLocations` when relating two sites.
- **Sharp messages & `context.severity`:** Omit per-report `severity` overrides so user/preset configs apply; write 1–2 direct sentences naming the symbol and concrete consequence (no preachy "bad practice" slop). Ship `fix` only when provably behavior-preserving.
- **Clean code:** ≤300 lines per `rule.ts`, flat `create(context)` pipeline, 5–25 line pure domain helpers, minimal capabilities, strict `validateOptions(raw: unknown)`, zero `isLikely*` helpers, zero copy-pasted AST primitives.
- **O(1) / O(depth) hot paths & session isolation:** Never linearly scan `ts.SourceFile` inside `onNode`; hoist constant `Set`/`Map`s to module scope; keep per-file memoization inside `create(context)` closures (never module-level mutable caches); zero filesystem/console/env/network access.

## 6. Mandatory Test Matrix (Real Contexts Only)

Test via `runRuleInMemory` or real `ts.Program` fixtures—never mock `ts.TypeChecker` or `AngularTypeIndex`. Include:

1. **Core valid & invalid cases** (exact count, rule ID, line/column, severity, message intent).
2. **All 4 anti-heuristic fixtures:**
   - **Aliased import** (`import { inject as ngInject } from '@angular/core'`) → must still report.
   - **Shadowed / unrelated symbol** (local `class HttpClient {}`, custom `.subscribe()`) → must not report.
   - **Unconventional naming** (`private api = inject(HttpClient)`, `itemsStream`) → identical behavior.
   - **Multi-binding isolation** (two `.subscribe()` calls, only one torn down) → reports only the leaked one.
3. **Syntax-variant & scope-boundary fixtures** (`?.`, `!`, `as`/`satisfies`, nested callbacks, standalone/NgModule, inline/external templates, modern/legacy control flow).
4. **Regression fixtures** for every real-world false positive or false negative.
