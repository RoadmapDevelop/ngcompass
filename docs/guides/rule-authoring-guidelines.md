# NgCompass Rule Authoring Guidelines

**Status:** Active standard for new and changed rules. Existing rules may predate these standards; inspect their behavior before using one as an exemplar. See [GUIDELINES.md](../../GUIDELINES.md) and [rule-expansion.md](../initiative/rule-expansion.md).

## Design the invariant

State the exact Angular or JavaScript failure mode and the evidence needed to prove it. Check the current built-in catalog for overlapping behavior before adding an ID. Preserve an existing rule's ID, severity, preset membership, message/location semantics, and fingerprint unless a change is intentionally versioned.

Match cheap syntax first, then verify semantics where the claim requires types or symbol origin. Prefer a missed uncertain case over a noisy false positive. Use `requirements.capabilities` to request only prepared artifacts the rule needs. `RuleDefinition` consists of `id`, `meta`, `requirements`, and `create(context)`; its visitor handles declared streams. `RuleCreationContext.report` uses the configured severity when the call omits `severity`.

## Available evidence

| Evidence                          | Implemented source                                                 | Use                                                               |
| --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Source text and TypeScript syntax | `SOURCE_TEXT_CAPABILITY`, `TYPESCRIPT_AST_CAPABILITY`              | Exact syntax forms and candidate filtering.                       |
| Styles and templates              | `STYLE_AST_CAPABILITY`, `ANGULAR_TEMPLATE_AST_CAPABILITY`          | Parsed style and Angular template structures.                     |
| Types and symbols                 | `ANGULAR_TYPE_CHECKER_CAPABILITY`, `AngularTypeIndex`              | Type checker and package-origin checks for supported known types. |
| Project context                   | `ANGULAR_PROJECT_CAPABILITY`, `ANGULAR_COMPONENT_GRAPH_CAPABILITY` | Cross-file Angular relationships where available.                 |

`AngularTypeIndex` currently recognizes specific package-owned types and symbols such as signals, RxJS observables, `HttpClient`, and injection tokens. It does **not** recursively unwrap unions/intersections or walk base types. It has no `DomSanitizer`/`Safe*` predicates. Extend the index with tests before relying on such behavior.

`src/rules/inspection/` exports focused AST navigation, class-member, RxJS, signal, and type-resolution helpers. There is no shared `ImportBindingTable`, `findEnclosingCallExpression`, `resolveAliasedSymbol`, or `unwrapTsExpression` API. Implement a focused helper with tests when an existing one cannot prove the invariant; do not cite or call an API that does not exist.

The `requirements.framework.minVersion` gate is implemented. Although `maxVersion` is accepted in the definition contract, the current registry metadata and version decision do not enforce it. A rule requiring an upper bound needs implementation and tests of that gate before the metadata can be trusted.

## Semantic and performance discipline

- Verify aliases and shadowing with AST bindings and, where needed, `ts.TypeChecker.getAliasedSymbol`; avoid deciding from names such as `http`, `*Service`, `get*`, or a trailing `$`.
- Track the specific binding and scope for teardown, guards, or resource ownership. A file-wide boolean cannot prove a particular call is safe.
- Respect nested functions, callbacks, classes, optional chaining, assertions, standalone/NgModule forms, and modern/legacy templates where the rule covers them.
- Use prepared source/program artifacts. Do not reparse or linearly rescan the entire file from each per-node callback. Keep mutable caches inside the rule creation/run scope.
- Report the narrowest stable span with deterministic ordering. Use `relatedLocations` for a second site and a fix only when behavior preservation is demonstrable.
- Keep rule modules cohesive and within the production 300-line gate. Rules do not read files, environment, or network and do not write to the console.

The existing `no-document-access` rule and some shared inspection helpers still use fallback parsing, name matching, or broad scanning. They are **migration candidates**, not examples that already satisfy every item above. Improve them with characterization tests and diagnostic parity checks rather than assuming a helper name proves semantic accuracy.

## Test the claim

Use `runRuleInMemory` or real program-backed fixtures, not mocked NgCompass domain objects. Include relevant positive and negative cases, aliases, shadowed unrelated symbols, unconventional names, multiple independent bindings, scope boundaries, supported syntax variants, and regression cases from observed false positives. Assert rule ID, count, location, severity, and diagnostic intent. Run focused tests plus `pnpm test`, `pnpm typecheck`, and `pnpm check:anatomy`; benchmark and compare output when changing hot paths.
