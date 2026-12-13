# Migrating to the Single `ngcompass` Package

NgCompass has consolidated ten legacy `@ngcompass/*` workspace packages and the unscoped `ngcompass` CLI package into one **`ngcompass`** npm package with typed subpath exports and automated internal boundary enforcement.

## What Changed

- **One package, one version:** Install and upgrade only `ngcompass` (CLI binary, Angular schematics, built-in rules, reporters, programmatic API, and testing utilities are all versioned and shipped together).
- **Zero CLI breaking changes:** All 10 commands (`init`, `analyze`, `config`, `cache`, `baseline`, `rules`, `circular`, `graph`, `complexity`, `visualize`), JSON/SARIF/HTML/Console report formats, exit codes, rule IDs, and `ng add ngcompass` schematics behave identically.
- **Backward-compatible config files:** Existing `ngcompass.config.ts` / `ngcompass.config.js` files that import `defineConfig` from `@ngcompass/config` continue to load transparently through NgCompass's config loader alias.

## Import Migration Table

| Legacy Package | New Import Path | Key Exports |
| --- | --- | --- |
| `ngcompass` (CLI) | `ngcompass` | `run`, `createNgCompass`, `defineConfig`, core contracts & types |
| `@ngcompass/config` | `ngcompass` or `ngcompass/node` | `defineConfig` |
| `@ngcompass/common` | `ngcompass` | Core contracts (`RuleDefinition`, `Diagnostic`, `FrameworkAdapter`, `CapabilityToken`, `FileSystemPort`, `CachePort`) |
| `@ngcompass/engine`, `@ngcompass/planner`, `@ngcompass/scanner`, `@ngcompass/baseline`, `@ngcompass/cache` | No direct replacement for internal low-level APIs | Use the supported `createNgCompass` API from `ngcompass/node` and `defineConfig` from `ngcompass` instead. |
| `@ngcompass/rules` | `ngcompass/rules` | `createBuiltinRuleRegistry`, `RuleRegistry`, built-in rule definitions, presets |
| `@ngcompass/reporters` | `ngcompass/reporters` | `getReporter`, `ConsoleReporter`, `JsonReporter`, `SarifReporter`, `HtmlReporter`, `renderUnitDiagram` |
| _(new)_ | `ngcompass/testing` | `runRuleInMemory`, `createFakeFrameworkAdapter`, `createVirtualWorkspace`, in-memory ports |
| `ngcompass/schematics/*` | `ngcompass/schematics/*` | Angular `ng-add` schematic collection |

## Updating `ngcompass.config.ts`

Existing configs continue working without edits:

```ts
// Still supported via built-in config loader alias:
import { defineConfig } from '@ngcompass/config';
```

When convenient, update to the canonical root import:

```ts
import { defineConfig } from 'ngcompass';

export default defineConfig({
  extends: ['ngcompass:recommended'],
});
```

## Deprecation Notice for `@ngcompass/*` Packages

The following internal scoped packages are deprecated and superseded by `ngcompass`:

- `@ngcompass/ast`
- `@ngcompass/baseline`
- `@ngcompass/cache`
- `@ngcompass/common`
- `@ngcompass/config`
- `@ngcompass/engine`
- `@ngcompass/planner`
- `@ngcompass/reporters`
- `@ngcompass/rules`
- `@ngcompass/scanner`

Remove any direct `@ngcompass/*` entries from `package.json` and install `ngcompass` directly:

```bash
pnpm remove @ngcompass/config @ngcompass/rules @ngcompass/reporters
pnpm add -D ngcompass
```

## Release Pipeline (Maintainers)

Single-version releases run directly from the repository root:

```bash
pnpm run typecheck
pnpm run test
pnpm run build:prod
pnpm run prerelease:check   # runs CLI + packed-tarball smoke tests and tarball manifest validation
pnpm run release:beta       # or: pnpm run release:stable
```
