# NgCompass Rule Authoring Guidelines

**Status:** Active rule-engineering standard  
**Scope:** All built-in, migrated, and contributed analysis rules in NgCompass  
**Companion docs:** [GUIDELINES.md](../../GUIDELINES.md) (§7 Rules engine, §8 Performance), [docs/initiative/rule-expansion.md](../initiative/rule-expansion.md)

---

## Core Philosophy

> **Match syntax to find candidates; verify semantics to emit diagnostics.**
>
> A great static-analysis rule has **one crisp invariant**, proves it from **real syntax or type facts** (never keyword guesses), pinpoints the **exact offending span**, runs in **linear time** on the shared single-pass stream, and earns developer trust by **preferring silence over noisy false positives**.

Every rule you ship is a contract with teams running NgCompass in CI. Sloppy rules—regex checks, name-suffix guesses, noisy "best practice" nags, copy-pasted AST walkers, and untested edge cases—erode trust in the entire analyzer.

---

## Part 1: Before You Write a Rule (Anti-Slop Gate)

### Rule 1: One crisp invariant per rule

Before writing code, state the invariant in one sentence: **what exact runtime bug, memory leak, security hole, hydration mismatch, performance regression, or migration hazard does this prevent?**

- Do **not** bundle multiple unrelated checks into one rule.
- Do **not** invent vague "code smell" or stylistic preference rules without a documented Angular failure mode.
- If you cannot articulate the concrete failure mode and a clean remediation, the rule is not ready to implement.

### Rule 2: Do not re-implement `tsc`, `ngtsc`, Oxlint, or ESLint

NgCompass differentiates itself through Angular-aware semantic, template, reactivity, SSR, zoneless, and architecture analysis.

- Never write a weaker clone of strict TypeScript errors, Angular template type-checking, or generic JS formatting/style lints.
- Before adding a rule, confirm it does not duplicate or contradict an existing NgCompass rule (e.g., advising `toSignal()` in a form that immediately triggers another rule without clear guidance).

### Rule 3: Version-gate accurately

Declare exact Angular version bounds in `requirements.framework` (`minVersion`, `maxVersion`).

- Never suggest `takeUntilDestroyed()` (`16.0`), `@for` / `@if` (`17.0`), `model()` (`17.2`), or `linkedSignal()` (`19.0`) to projects pinned to an older Angular version.
- Gate legacy-deprecation rules so they stay silent on codebases that cannot yet adopt the replacement.

---

## Part 2: The Evidence Hierarchy

Always use the **cheapest exact source of truth** that actually proves the invariant—never drop below the level required for correctness:

| Level | NgCompass Mechanism | Use for | Do **not** use for |
| --- | --- | --- | --- |
| **1. Syntax AST** | `TYPESCRIPT_AST_CAPABILITY` (Oxc AST), `STYLE_AST_CAPABILITY` | Syntactic forms (`@for`, decorator presence, literal shapes) and fast candidate pre-filtering | Inferring symbol origin or receiver types |
| **2. Import Binding Table** | File-scoped map built from Oxc `ImportDeclaration` nodes (never regex) | Resolving aliased/namespaced imports in syntax-tier rules (`import { inject as di } from '@angular/core'`) | Resolving method calls on receivers typed in another file |
| **3. Template AST** | `ANGULAR_TEMPLATE_AST_CAPABILITY` (`Template`, `TemplateExpression`, `TemplateAttribute`, `TemplateBlock`) | Template structure, bindings, pipes, control-flow blocks | Regex-parsing raw HTML or attribute strings |
| **4. Type & Symbol Semantics** | `ANGULAR_TYPE_CHECKER_CAPABILITY` (`ts.TypeChecker` + `AngularTypeIndex`) | Receiver types (`Observable`, `WritableSignal`, `HttpClient`, `DomSanitizer`, `SafeHtml`), package origin, DOM/TS lib globals | Calling `getTypeAtLocation` on every AST node without a cheap syntax filter |
| **5. Intra-procedural Dataflow** | Local binding, assignment, and control-flow tracking within a method or class | Tracking whether a specific `Subscription` is torn down or whether an SSR guard dominates a DOM access | File-wide booleans like "is there *any* `.unsubscribe()` anywhere in this file?" |
| **6. Project / Cross-file Graph** | `ANGULAR_PROJECT_CAPABILITY`, `ANGULAR_COMPONENT_GRAPH_CAPABILITY`, `ProjectContext` | Component ↔ template cross-refs, NgModule/standalone graphs, 1-hop service return types | Guessing cross-file relationships via naming conventions (`$` stripping) |
| **7. Heuristic (Last Resort)** | Explicit `confidence: 'low' \| 'medium'`, advisory severity only | Genuine cases where static proof is impossible | Default `error` rules or `strict` / `recommended` CI profiles |

---

## Part 3: Semantic Accuracy & Anti-Heuristic Rules

### Rule 4: Never guess types or roles from names, prefixes, or suffixes

Variable, property, method, pipe, and class names belong to the user, not the framework.

- **Forbidden:**
  - Guessing HTTP observables from property names (`http`, `httpClient`, `_http`) or method prefixes (`get*`, `fetch*`, `load*`, `save*`, `delete*`).
  - Guessing `@Injectable()` classes from class suffixes (`*Service`, `*Facade`, `*Store`, `*Repository`, `*Client`).
  - Guessing template bindings by stripping trailing `$` (`users$` → `users`).
  - Guessing XSS safety from pipe or method names (`safeHtml`, `sanitize*`, `getSafe*`).
- **Required instead:** Ask `ts.TypeChecker` and `AngularTypeIndex`:
  - `angularTypes.isHttpClient(receiverType)`
  - `angularTypes.isObservable(receiverType)` / `angularTypes.isSubjectLike(receiverType)`
  - `angularTypes.isInjectableClass(symbol)` / `angularTypes.isInjectionToken(type)`
  - `angularTypes.isSignal(type)` / `angularTypes.isWritableSignal(type)`

```ts
// BAD: Naming heuristic — misses `this.api.get(...)` and misclassifies `this.store.getUser(id)`
if (HTTP_CLIENT_PROP_NAMES.has(propName) || methodName.startsWith('fetch')) {
  return true;
}

// GOOD: Semantic receiver check
const receiverType = typeChecker.getTypeAtLocation(callExpr.expression.expression);
if (angularTypes.isHttpClient(receiverType)) {
  return true;
}
```

### Rule 5: Always use the two-stage pattern (AST pre-filter → semantic proof)

Do not skip `TypeChecker` out of fear of slowness, and do not invoke `TypeChecker` blindly on every node.

1. **Stage 1 (Cheap Oxc pre-filter):** Match the narrow syntactic candidate (`CallExpression` with `.subscribe`, candidate global identifier, decorator name, etc.).
2. **Stage 2 (Semantic confirmation):** Map only matching candidates to the TypeScript AST and confirm type or package origin via `TypeChecker` + `AngularTypeIndex`.

```ts
// Stage 1: O(1) syntax filter on Oxc node
if (!isSubscribeCall(astNode)) return;

// Stage 2: Semantic confirmation only on actual `.subscribe()` calls
const tsNode = findTsNodeAtPosition(sourceFile, getNodeStart(astNode));
const tsCall = findEnclosingCallExpression(tsNode);
if (!tsCall || !ts.isPropertyAccessExpression(tsCall.expression)) return;

const receiverType = typeChecker.getTypeAtLocation(tsCall.expression.expression);
if (!angularTypes.isObservable(receiverType) && !angularTypes.isSubjectLike(receiverType)) {
  return; // Not an RxJS Observable — never flag custom `.subscribe()`
}
```

Good existing reference: [no-document-access/rule.ts](../../src/rules/angular/ssr/no-document-access/rule.ts) (`CANDIDATE_NAMES` pre-filter → `resolvesToDomGlobal` via `isDomLibSymbol`).

### Rule 6: Never scrape code, imports, or templates with regular expressions

Regular expressions do not understand comments, string literals, escaping, multiline syntax, aliases, or nested expressions.

- **Forbidden:**
  - `sourceText.match(/import\s*\{[^}]+\}\s*from\s*['"]rxjs['"]/)`
  - Regexing raw template attribute strings (`/\|\s*(safeHtml|sanitize)\b/i`, `/[.(|?]/`)
  - Regex-parsing `*ngFor` microsyntax or `@for` parameters inside a rule
  - Substring scans (`source.content.includes('ChangeDetectorRef')`)
- **Required instead:**
  - Read `ImportDeclaration` AST nodes (ideally via a single shared file-scoped `ImportBindingTable` artifact) to resolve imported names and aliases.
  - Consume structured AST nodes from `ANGULAR_TEMPLATE_AST_CAPABILITY`. If the template provider lacks a structured field (e.g., parsed `*ngFor` `trackBy` expression or pipe nodes), **add it once in the template provider** rather than regex-parsing inside rules.

### Rule 7: Always verify symbol origin and unwrap aliases

Checking `callee.name === 'inject'` or `propName === 'bypassSecurityTrustHtml'` fails in both directions:

- **False negative:** `import { inject as ngInject } from '@angular/core';`
- **False positive:** a local `function effect() {}`, a custom store's `.subscribe()`, or a user-defined `class ChangeDetectorRef {}`.

**Required:**
- In **type-aware rules**, resolve the symbol, unwrap `ts.SymbolFlags.Alias` via `typeChecker.getAliasedSymbol(symbol)`, and verify package/library origin (`angularTypes.isFromPackage(resolved, '<pkg>')`, `isDomLibSymbol`, `isTypeScriptLibSymbol`).
- In **syntax-only rules**, resolve identifiers against the file's AST `ImportDeclaration` bindings so both aliased imports and local shadowing work accurately.

```ts
function resolveAliasedSymbol(
  symbol: ts.Symbol | undefined,
  typeChecker: ts.TypeChecker
): ts.Symbol | undefined {
  if (!symbol) return undefined;
  return symbol.flags & ts.SymbolFlags.Alias
    ? typeChecker.getAliasedSymbol(symbol)
    : symbol;
}
```

### Rule 8: Walk type hierarchies and unwrap syntax/type wrappers

Real TypeScript code wraps expressions and types constantly:

- **Syntax wrappers:** always unwrap `ParenthesizedExpression`, `TSAsExpression`, `TSNonNullExpression`, `TSSatisfiesExpression`, `TSInstantiationExpression`, and `ChainExpression` (`a?.b()`). Use `unwrapNode` on Oxc ASTs and an equivalent unwrapper on TypeScript ASTs.
- **Type wrappers:** handle `UnionType` (e.g., `Observable<User> | null | undefined`), `IntersectionType`, type aliases (`type UserStream = Observable<User>`), and inheritance via `type.getBaseTypes()` (e.g., `Subject`, `BehaviorSubject`, and custom `Observable` subclasses). Centralize and memoize these predicates inside [angular-type-index.ts](../../src/frameworks/angular/semantics/angular-type-index.ts).

### Rule 9: Replace open-ended allowlists/denylists with type- or property-based checks

- **Allowed:** Closed, finite **framework specification enums** (e.g., the 5 `DomSanitizer.bypassSecurityTrust*` methods, the 5 Angular DI parameter decorators `@Inject`/`@Optional`/`@Self`/`@SkipSelf`/`@Host`, or `WritableSignal`'s `set`/`update` methods) **when paired with receiver/origin verification**.
- **Forbidden:** Open-ended user-space allowlists or keyword guesses (e.g., pipe-name lists for sanitization, or a global `ALLOWED_MEMBER_CALL_NAMES` allowing `.replace()` on arbitrary objects).
  - For `[innerHTML]` / `[style]`: resolve the bound expression or pipe `transform()` return type and check for `SafeHtml` / `SafeStyle` / `SafeUrl` / `SafeResourceUrl` from `@angular/platform-browser`.
  - For template method calls: verify the receiver's type (`Signal`, or immutable TS lib primitives) instead of trusting a global method-name list.

### Rule 10: Track binding-level dataflow, never file-wide booleans

File-wide or class-wide boolean flags silently mask real bugs.

- **Forbidden:** Suppressing *every* `.subscribe()` in a file because *any* `.unsubscribe()` exists somewhere in `ngOnDestroy`.
- **Required:** Track the specific binding:
  - Does this `.subscribe()` receiver pipe through a verified teardown operator (`takeUntilDestroyed` from `@angular/core/rxjs-interop`, or `takeUntil`/`take`/`first`/`takeWhile` from `rxjs`)?
  - Or is this `.subscribe()` return value assigned to a property/variable or passed to `Subscription.add(...)` that is `.unsubscribe()`d in `ngOnDestroy` / `DestroyRef.onDestroy(...)`?
- For SSR guards (`isPlatformBrowser` / `isPlatformServer`), verify the symbol comes from `@angular/common` and handle both wrapping `if` branches **and** dominating early returns (`if (isPlatformServer(this.platformId)) return;`).

### Rule 11: Classify unavoidable heuristics honestly

When static certainty is genuinely impossible:

1. Set `meta.confidence` (or per-diagnostic `confidence`) to `'medium'` or `'low'`—never `'high'`.
2. Keep default severity at `'info'` or `'warn'` and **exclude the rule from `'error'` severity in `strict` / `recommended` presets**.
3. State clearly in the rule description and diagnostic message why the finding is advisory.
4. When uncertain whether code is broken, **prefer silence over a false positive**.

---

## Part 4: AST Traversal, Scope Boundaries & Angular Completeness

### Rule 12: Respect function and class scope boundaries

One of the most common static-analysis bugs is walking blindly into nested scopes.

- When inspecting the body of `computed(() => { ... })`, `effect(() => { ... })`, or a lifecycle hook, **explicitly decide** whether nested `ArrowFunction`, `FunctionExpression`, `FunctionDeclaration`, `MethodDeclaration`, `GetAccessor`, `SetAccessor`, or inner `ClassExpression` nodes stop traversal or create a fresh scope.
- Example: a callback passed to `addEventListener('click', () => this.count.set(1))` does **not** execute synchronously during the outer `computed()` derivation; a naive recursive walk would misattribute it.
- Always guard against visiting `parent` / metadata keys or cyclic object graphs.

### Rule 13: Never re-parse files or synthesize detached `ts.SourceFile`s for type-checking

- Rules must **never** call `ts.createSourceFile(...)`, `parseSync(...)`, or parse HTML/CSS on their own.
- A detached `ts.createSourceFile(...)` is **not bound to `ts.Program`**. Passing its nodes to `typeChecker.getTypeAtLocation(...)` or `getSymbolAtLocation(...)` produces broken or silently empty results.
- Always read the program-bound `ts.SourceFile` from `tsAst?.sourceFile` or `typeInfo?.program?.getSourceFile(context.filePath)`. If it is unavailable, skip type-dependent checks cleanly.

### Rule 14: Handle the full Angular & TypeScript syntax surface—not only the happy path

Before considering a rule complete, verify it handles real-world syntax variations cleanly:

- **TypeScript:** optional chaining (`a?.b()`), non-null assertions (`a!.b()`), `as` / `satisfies` casts, bracket string access (`this['http']`), private `#fields`, `accessor` properties, constructor parameter properties (`constructor(private x: Foo)`), getters/setters, and re-exported/aliased imports.
- **Angular components & reactivity:** standalone components **and** NgModule-declared components; `@Input()`/`@Output()`/`@ViewChild()` decorators **and** `input()`/`input.required()`/`output()`/`model()`/`viewChild()`/`contentChild()` signal APIs; `Component` **and** `Directive` (and `Injectable`/`Pipe` where relevant).
- **Angular templates:** inline `template: \`...\`` **and** external `templateUrl` (preserving accurate line/column offsets in both!); modern control flow (`@if`, `@for`, `@switch`, `@defer`) **and** legacy structural directives (`*ngIf`, `*ngFor`, `*ngSwitch`).

### Rule 15: Never hide bugs with broad `try { ... } catch {}`

Broad `catch {}` blocks around AST inspection or type resolution turn real analyzer bugs into silent false negatives.

- Write narrow, total helper functions that check preconditions (`if (!node || !sourceFile) return undefined;`) instead of catching exceptions for normal control flow (`GUIDELINES.md` §9).
- The executor already isolates unexpected per-rule exceptions via `InfrastructureErrorCollector`. Let real invariant violations surface in tests instead of swallowing them.

---

## Part 5: Diagnostic Craftsmanship

### Rule 16: Pinpoint the exact offending span

Report diagnostics on the **narrowest AST node that explains the violation**:

- Report on the offending `.subscribe(...)` call, constructor parameter, decorator, signal write, or template attribute—**not** on line 1, the file root, or the entire `@Component` class declaration.
- When a rule relates two code locations (e.g., an `@Input() value` paired with `@Output() valueChange`, or a subscription site and `ngOnDestroy`), populate `relatedLocations` on `DiagnosticReportInput`.

### Rule 17: Guarantee zero duplicate diagnostics and deterministic order

- Never emit multiple diagnostics for the same root cause (e.g., a nested `MemberExpression` walk reporting `document.body.style.color` three times). Track reported offsets or report only at the root/outermost offending expression.
- Emit diagnostics in deterministic source order (never depend on unstable `Set`/object iteration order across unrelated collections). Fingerprints (`Diagnostic.fingerprint`) and golden snapshots rely on deterministic ordering and stable wording.

### Rule 18: Respect `context.severity` and write sharp, non-preachy messages

- Omit `severity` in `context.report(...)` (or pass `context.severity`) so user configuration and preset overrides (`presetSeverities`) take effect cleanly. Only override `severity` per diagnostic when a single rule intentionally distinguishes distinct risk levels (and document why).
- Write diagnostic messages as **1–2 direct, concrete sentences**:
  1. Name the specific offending symbol or construct.
  2. State the concrete consequence (memory leak, XSS vector, change-detection thrash, SSR crash).
  3. Put the remediation in `meta.recommendation` or `input.suggestion`.
- **Ban "slop" phrasing:**
  - BAD: `"It is considered bad practice to use subscribe in components. You should consider using toSignal instead."`
  - GOOD: `"'users$' is subscribed without teardown and can outlive the component; pipe through takeUntilDestroyed() or convert it with toSignal()."`

### Rule 19: Auto-fixes must be provably behavior-preserving

- Never ship a `fix` (`DiagnosticFix`) that can silently alter runtime semantics, drop comments, break TypeScript types, leave unused/missing imports, or rely on guessed identifiers.
- When remediation requires developer judgment or import/template coordination, provide `suggestion`, `codeExample`, or official Angular `migration` metadata (`MigrationMetadata`) instead of a risky auto-fix.

---

## Part 6: Code Elegance & Anti-Slop Structure

### Rule 20: Keep rules small, flat, and linear

Following [GUIDELINES.md](../../GUIDELINES.md) §3:

- Target **≤300 physical lines** per `rule.ts` (most crisp rules belong in **70–180 lines**).
- Keep `create(context)` short and readable as an ordered pipeline of named steps.
- Extract small, pure domain helpers (**5–25 lines**, **≤2 levels of nesting**, guard clauses and early returns first).
- Use domain names (`collectTeardownBindings`, `isSafeHtmlBinding`, `classifyEffectCall`), never vague grab-bags (`helpers.ts`, `utils.ts`, `common.ts`, `ruleManager.ts`).

### Rule 21: Zero slop abstractions and zero copy-paste helpers

- **No speculative abstraction:** do not create class hierarchies, visitor factories, or strategy objects for a single rule. Plain modules, pure functions, and `defineRule(...)` are the standard.
- **No copy-pasted primitives:** do not duplicate `walkCalls`, `hasInputDecorator`, `resolveAliasedSymbol`, or `unwrapTsExpression` across multiple `rule.ts` files. Once a pure inspection primitive is used by 2–3+ rules, promote it to:
  - [angular-type-index.ts](../../src/frameworks/angular/semantics/angular-type-index.ts) (for cached semantic/type queries), or
  - a focused domain module under `src/rules/inspection/` (for pure AST navigation).
- **No `isLikely*` helpers:** the word `Likely` in a shared helper name is a red flag that a heuristic is hiding inside infrastructure.
- **No dead weight:** zero `any`, zero unused options/capabilities, zero redundant defensive null-checks for already-narrowed types, and zero comments that merely narrate the next line (`// Check if callee is an identifier`). Comment **why**—invariants, Angular compiler quirks, and non-obvious false-positive exclusions.

### Rule 22: Declare minimal capabilities and validate options strictly

- Request only the **narrowest** `CapabilityRequirement`s the rule truly uses (`requireCapability` vs `optionalCapability`). Never require `ANGULAR_TYPE_CHECKER_CAPABILITY` or `ANGULAR_PROJECT_CAPABILITY` on a pure syntax/template rule—doing so forces unnecessary work in syntax-only runs.
- Every rule with configurable options must export frozen `defaultOptions` and a strict `validateOptions(raw: unknown)` guard (rejecting invalid shapes with actionable errors, never using `raw as MyOptions`).

---

## Part 7: Hot-Path Performance & Determinism

Built-in rules run as passive single-pass observers across thousands of files.

### Rule 23: Keep per-node callbacks O(1) or O(depth)—never O(N²)

- Subscribe to the narrowest `streamTypes` (`CallExpression`, `NewExpression`, `DecoratedProperty`, `ImportDeclaration`, `AnyAngularClass`, `TemplateExpression`, `TemplateAttribute`, `TemplateBlock`, `Template`).
- **Avoid the O(N²) lookup trap:** inside `onNode`, never scan the entire `ts.SourceFile` linearly (e.g., DFS over all statements on every `CallExpression`). Use range-pruned descent like `findTsNodeAtPosition` (which only descends into children whose `[start, end)` contains `pos`, giving **O(AST depth)**) or walk the class/file **once** per file/class node.
- Hoist constant `Set`s, `Map`s, and static lookup tables to module scope.
- Avoid `Object.keys` / `Object.entries` / `JSON.stringify` / array cloning inside hot per-node loops.

### Rule 24: Pure, session-isolated, and deterministic

- **Per-file memoization belongs inside `create(context)` closures**, never in module-level mutable `Map`/`Set` caches (module-level mutable state leaks across concurrent `AnalysisSession`s and breaks determinism).
- Cross-file caches belong exclusively in session-scoped artifacts or `WeakMap<ts.Symbol, ...>` inside `AngularTypeIndex`.
- Rules must never touch the filesystem (`node:fs`), `console`, `process.env`, `Date.now()`, `Math.random()`, or network APIs.

---

## Part 8: Testing That Proves Robustness

Code coverage alone does not prove a rule is non-heuristic. Every new or refactored rule must ship tests under `tests/unit/rules/` and fixtures under `tests/fixtures/rules/` covering all four layers:

### 1. Core Valid & Invalid Cases
- Clear positive cases (should report exact count, rule ID, line, column, severity, and message intent).
- Clear negative cases (idiomatic compliant Angular patterns).

### 2. The 4 Mandatory Anti-Heuristic Fixtures
If a rule fails any of these, it is relying on a heuristic:

| Fixture Class | Example | Expected Behavior |
| --- | --- | --- |
| **Aliased import** | `import { inject as ngInject, ChangeDetectorRef as Cdr } from '@angular/core';` | Must **still report** |
| **Shadowed / unrelated symbol** | Local `class HttpClient {}`, custom `{ subscribe(fn) {} }`, local `function effect() {}` | Must **not report** |
| **Unconventional naming** | `private api = inject(HttpClient)` (not `this.http`), `@Injectable() class AuthGateway` (no `Service` suffix), `itemsStream` (no `$` suffix) | Identical behavior to conventional names |
| **Multi-binding isolation** | Two `.subscribe()` calls in one class where only **one** is unsubscribed in `ngOnDestroy` | Reports **only** the leaked subscription |

### 3. Syntax-Variant & Scope-Boundary Fixtures
- Optional chaining (`this.data$?.subscribe(...)`), non-null assertions (`this.el!.nativeElement`), `as`/`satisfies` casts.
- Nested callback/closure boundary (side effect inside an event callback nested in `computed()`, or nested function inside a lifecycle hook).
- Relevant Angular variants: standalone vs NgModule, inline `template` vs external `templateUrl`, `@for`/`@if` vs `*ngFor`/`*ngIf`, signal vs decorator APIs.

### 4. Real-Context & Regression Discipline
- Test rules through the real public contract (`runRuleInMemory` in [rule-harness.ts](../../src/testing/rule-harness.ts) or real `ts.Program` fixtures for type-aware rules). **Never mock `ts.TypeChecker` or `AngularTypeIndex`** to make a rule test pass.
- Every false positive or false negative reported in the wild requires a permanent regression fixture **before** the fix is considered done.

---

## Part 9: Pre-PR Rule Quality Gate Checklist

Verify every box before opening or approving a PR that adds or modifies a rule:

**Design & Value**
- [ ] Rule enforces one crisp, documented Angular invariant (not a vague style nag or `tsc`/ESLint clone).
- [ ] `requirements.framework` version bounds match the Angular APIs involved.
- [ ] No duplication or contradiction with existing rules.

**Semantic Accuracy (Anti-Heuristic)**
- [ ] Zero `RegExp` or substring checks against raw `sourceText` or template attribute strings.
- [ ] Zero naming-convention heuristics (prefix/suffix lists, `http` prop guesses, `$` stripping, pipe-name regexes).
- [ ] Every framework/RxJS/DOM symbol is verified for package/lib origin (aliasing + shadowing safe).
- [ ] Type-aware rules use the two-stage pattern (Oxc pre-filter → `TypeChecker` / `AngularTypeIndex`).
- [ ] Zero file-wide boolean suppressions hiding unrelated violations in the same file.
- [ ] No new `isLikely*` helpers introduced.

**Robustness, Craft & Performance**
- [ ] Function/class scope boundaries and TS/Angular syntax wrappers (`?.`, `!`, `as`, `satisfies`, unions, base types) are handled explicitly.
- [ ] No detached `ts.createSourceFile(...)` calls or broad `try { ... } catch {}` swallowing.
- [ ] Diagnostics pinpoint the narrowest offending span, respect `context.severity`, emit deterministically with zero duplicates, and use crisp, non-preachy messages.
- [ ] File is ≤300 lines, helpers are cohesive (5–25 lines), no slop abstractions, minimal capabilities declared, options validated.
- [ ] Per-node hot paths avoid O(N²) full-file scans and module-level mutable state.

**Tests**
- [ ] Positive, negative, syntax-variant, scope-boundary, and all **4 anti-heuristic fixtures** pass using real AST/type contexts.
- [ ] `pnpm typecheck && pnpm test && pnpm build` pass with golden parity preserved (where modifying existing rules).
