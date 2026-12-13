# NgCompass Rule Coverage Expansion Initiative

**Status:** Proposed coverage work with an implemented starting catalog. This plan is not a list of unimplemented rules: many candidates in the original waves are already built in. Check `src/rules/catalog.ts`, category indexes under `src/rules/`, and `src/rules/presets/index.ts` before opening work for a candidate.

## Goal

Expand trusted Angular coverage by filling demonstrated gaps without duplicating existing diagnostics or sacrificing precision, compatibility, or analyzer throughput. Count validated failure modes and false-positive rates, not just rule IDs.

## Current implementation boundary

The built-in catalog currently registers 47 `RuleDefinition`s and eight presets: `recommended`, `strict`, `performance`, `reactivity`, `security`, `ssr`, `zoneless`, and `all`. `ngcompass rules` lists rules, `ngcompass rules <rule-id>` inspects one, and `ngcompass rules --preset <name>` filters the list. There are no `rules list`, `rules explain`, `rules coverage`, or `rules overlaps` subcommands. The CLI preset help text currently omits three valid presets; that is a code issue, not a reason to document fewer presets.

`Diagnostic.analysisKind` currently accepts `syntax`, `template`, `style`, `type-aware`, `project`, and `external`. Rule metadata also contains optional confidence and migration information where defined by the current contracts. `RuleMaturity`, `RuleScope`, and `Fixability` are proposed ideas, not implemented types or fields. `requirements.framework.minVersion` is considered by the current version gate; `maxVersion` is declared in the rule contract but is not enforced by the registry/version gate. Do not promise upper-bound gating without implementing and testing it.

## Gap discovery

1. Inventory registered IDs, category placement, presets, version gates, and existing tests from source. Check exported rule definitions that are not in the built-in catalog; `no-directive-writable-property` is currently one such omission.
2. Describe a concrete Angular failure mode and the evidence required to detect it. Search existing rule semantics, not just IDs, for overlap.
3. Classify the required syntax, template, type, project, or external evidence with the current `AnalysisKind` values.
4. Check Angular/TypeScript version compatibility, confidence, false-positive risks, and whether an existing provider owns the diagnostic.
5. Prioritize a small validated gap, then add a rule proposal with acceptance fixtures and a performance budget.

Rules such as `rxjs-no-nested-subscribe`, `signal-no-side-effects-in-computed`, `template-prefer-control-flow`, `no-document-access`, `no-bypass-sanitization`, and `spec-no-focused-test` already exist. Any new proposal in these areas must show a distinct failure mode or improve the existing rule with parity and regression evidence.

## Rule lifecycle

| Stage          | Completion evidence                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Candidate      | Concrete failure mode, Angular versions, and overlap check.                                                    |
| Design         | Evidence source, rule ID, capability requirements, diagnostic span, false-positive cases, and cost estimate.   |
| Implementation | Self-contained `rule.ts` and `index.ts`, category/catalog registration, and preset metadata where appropriate. |
| Validation     | Positive, negative, alias/shadowing, syntax-variant, and scope-boundary fixtures through real contexts.        |
| Release        | Diagnostic parity or intentional versioned change, docs, benchmark comparison for hot paths.                   |

Use [rule-authoring-guidelines.md](../guides/rule-authoring-guidelines.md) and `GUIDELINES.md` for current authoring standards. The guide contains aspirational standards; inspect an existing rule before treating it as an exemplar.

## Coverage dimensions

Track correctness, reactivity, templates, SSR, security, performance, modernization, accessibility, architecture, and testing. Measure whether each domain has meaningful Angular-specific evidence, representative project fixtures, documented version behavior, and stable diagnostics. A coverage dashboard and additional profiles such as accessibility or architecture would be new product work; neither exists today.

## Quality gates

- Preserve exact rule IDs, default severity, preset membership, diagnostics, and fingerprints for existing rules unless the change is intentionally versioned.
- Prefer structural and semantic evidence; use confidence and severity to communicate unavoidable uncertainty.
- Test aliases, shadowing, unrelated symbols, multiple bindings, nested callbacks, inline/external templates, and supported Angular syntax relevant to the specific rule.
- Avoid duplicate parsing or whole-file scans in per-node callbacks; share capabilities and keep state per run.
- Run focused rule tests, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm check:anatomy`. Compare representative benchmarks and diagnostic output when hot paths change.

The next planning step is a fresh catalog-versus-risk inventory. The original wave list should not be used as an implementation queue without checking already-registered rules and their behavior.
