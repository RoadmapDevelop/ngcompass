<div align="center">
  <h1>ngcompass</h1>
  <p><strong>Angular-aware static analysis for architecture, performance, SSR, security, and code quality.</strong></p>
  <p>
    <a href="https://www.npmjs.com/package/ngcompass"><img src="https://img.shields.io/npm/v/ngcompass/beta?label=beta&color=ec4899&style=flat-square" alt="npm beta"></a>
    <img src="https://img.shields.io/badge/Angular-aware-dd0031?style=flat-square" alt="Angular-aware">
    <img src="https://img.shields.io/badge/Node.js-%5E20.19%20%7C%7C%20%3E%3D22.12-339933?style=flat-square" alt="Node.js ^20.19 or >=22.12">
    <img src="https://img.shields.io/badge/license-MIT-6366f1?style=flat-square" alt="MIT">
  </p>
</div>

## Overview

ngcompass is a command-line static analysis tool built for Angular projects. It reads TypeScript, Angular templates, styles, and project configuration without running the application, then reports issues that generic TypeScript linters often miss.

It is designed for teams that want a clearer view of Angular-specific risks: component architecture, rendering performance, SSR compatibility, Signals and RxJS patterns, template safety, and modern Angular API adoption.

## Highlights

| Area         | What ngcompass helps find                                                                     |
| ------------ | --------------------------------------------------------------------------------------------- |
| Architecture | Circular dependencies and component relationship reports                                        |
| Performance  | Missing `OnPush`, expensive template expressions, missing `trackBy`, and inefficient bindings |
| SSR          | Browser-only APIs in universal code, hydration risks, and render lifecycle pitfalls           |
| Security     | Unsafe template bindings and sanitizer bypasses                                               |
| Reactivity   | RxJS subscription issues, Signals misuse, and migration opportunities                         |
| Code quality | Deprecated patterns, focused tests, and modern Angular API improvements                       |

## Installation

Install the beta CLI globally:

```bash
npm install -g ngcompass@beta
```

Or add it to a project:

```bash
npm install --save-dev ngcompass@beta
```

Using pnpm:

```bash
pnpm add -D ngcompass@beta
```

> ngcompass is currently in beta. Install with `@beta` to opt in to the prerelease channel.

## Quick Start

```bash
cd my-angular-app
ngcompass init
ngcompass analyze
```

Generate a self-contained visual report:

```bash
ngcompass analyze --format ui
```

Run through a project-local install:

```bash
npx ngcompass analyze
pnpm exec ngcompass analyze
```

## Output Formats

| Command                                                | Output                         |
| ------------------------------------------------------ | ------------------------------ |
| `ngcompass analyze`                                    | Default terminal report        |
| `ngcompass analyze --format console --compact`         | Compact one-line issue output  |
| `ngcompass analyze --format html --output report.html` | Self-contained HTML report     |
| `ngcompass analyze --format ui`                        | Interactive HTML report alias  |
| `ngcompass analyze --format json > results.json`       | Machine-readable JSON          |
| `ngcompass analyze --format sarif > results.sarif`     | SARIF for GitHub Code Scanning |

## Configuration

Create a configuration file:

```bash
ngcompass init
```

This creates `ngcompass.config.ts`. The canonical configuration is:

```ts
import { defineConfig } from 'ngcompass';

export default defineConfig({
  extends: 'ngcompass:recommended',

  include: ['**/*.ts', '**/*.html'],

  exclude: [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/*.spec.ts',
    '**/*.test.ts',
  ],

  profiles: {
    ci: {
      outputFormat: 'json',
      maxWarnings: 0,
    },
  },
});
```

The current `init` and `ng add` templates still emit an import from the retired `@ngcompass/config` package. The config loader aliases that import for backward compatibility, but `ngcompass` is the published import path; replace it in generated files for editor and direct TypeScript resolution. In an Angular workspace, `init` may detect project source roots and narrow the generated `include` patterns.

Configuration `outputFormat` supports `text`, `json`, `sarif`, and `html`; the CLI `--format` accepts `console`, `json`, `sarif`, `html`, and `ui`. HTML and UI formats open the report automatically. `ng add ngcompass` also installs the configuration schematic in Angular workspaces.

### Presets

| Preset                  | Purpose                                     |
| ----------------------- | ------------------------------------------- |
| `ngcompass:recommended` | Balanced default for most Angular projects  |
| `ngcompass:strict`      | Stronger enforcement for mature codebases   |
| `ngcompass:performance` | Rendering and change-detection checks       |
| `ngcompass:reactivity`  | Signals and RxJS correctness                |
| `ngcompass:security`    | Security-focused Angular checks                     |
| `ngcompass:ssr`         | Server rendering and hydration safety               |
| `ngcompass:zoneless`    | Zoneless Angular, signals, and `NgZone` discipline  |
| `ngcompass:all`         | Every built-in rule at its default severity         |

Override individual rules in the same config:

```ts
export default defineConfig({
  extends: ['ngcompass:recommended', 'ngcompass:performance'],
  rules: {
    'prefer-on-push-component-change-detection': 'error',
    'no-document-access': 'warn',
  },
});
```

## Commands

| Command                     | Description                                                                   |
| --------------------------- | ----------------------------------------------------------------------------- |
| `ngcompass init`            | Create `ngcompass.config.ts`                                                  |
| `ngcompass analyze`         | Run analysis                                                                  |
| `ngcompass rules`           | List available rules                                                          |
| `ngcompass rules <name>`    | Inspect one rule                                                              |
| `ngcompass config health`   | Validate configuration                                                        |
| `ngcompass cache info`      | Show cache status                                                             |
| `ngcompass cache clear`     | Clear cached analysis data                                                    |
| `ngcompass cache path`      | Print the cache directory                                                     |
| `ngcompass baseline create` | Record existing violations as the baseline                                    |
| `ngcompass baseline update` | Refresh counts for the rules and files scanned                                |
| `ngcompass baseline prune`  | Lower counts to reality and drop stale entries                                |
| `ngcompass baseline show`   | List what the baseline is hiding                                              |
| `ngcompass circular`        | Detect circular dependencies in the project import graph                      |
| `ngcompass graph`           | Export the project dependency graph as JSON                                   |
| `ngcompass complexity`      | Report cyclomatic and cognitive complexity per function, grouped by file      |
| `ngcompass visualize <file>` | Visualize one file as a unit: its template, styles, spec, and dependencies   |

### Analyze Options

| Option                         | Description                                             |
| ------------------------------ | ------------------------------------------------------- |
| `--format <fmt>`               | `console`, `json`, `sarif`, `html`, or `ui`             |
| `--output <path>`              | Output path for HTML/UI reports                         |
| `--compact`                    | Use compact issue output                                |
| `-q, --quiet`                  | Show summary counts only                                |
| `--no-recommendation`          | Hide fix recommendations                                |
| `--rule <id>`                  | Run one rule in isolation                               |
| `--force`                      | Ignore cached results                                   |
| `-p, --profile <name>`         | Run a named config profile                              |
| `--max-workers <n>`            | Limit worker threads                                    |
| `--skip-type-check`            | Skip rules that require TypeScript type checking        |
| `--baseline [path]`            | Hide violations recorded in a baseline file             |
| `--no-baseline`                | Ignore the configured baseline for this run             |

## Baseline (Gradual Adoption)

Adopting strict rules on an existing codebase usually means thousands of violations on day one. A baseline records what already exists so CI fails only on **newly introduced** violations.

```bash
ngcompass baseline create   # record today's violations
git add .ngcompass/baseline.json
```

```ts
export default {
  baseline: { enabled: true },
};
```

From then on `ngcompass analyze` reports only what is new. Existing debt stays silent until someone fixes it:

```bash
ngcompass baseline show    # what is currently hidden, worst files first
ngcompass baseline prune   # tighten the baseline after cleanup
```

The baseline records a count per file and rule, so it survives line shifts and reformatting. Adopt one rule at a time with `ngcompass baseline update --rule <id>` — entries for other rules are left untouched.

| Option              | Default                    | Description                                                     |
| ------------------- | -------------------------- | --------------------------------------------------------------- |
| `baseline.enabled`  | `false`                    | Apply the baseline during `analyze`                             |
| `baseline.path`     | `.ngcompass/baseline.json` | Where the baseline lives                                        |
| `baseline.onStale`  | `warn`                     | What to do when violations were fixed: `ignore`, `warn`, `error` |

Note that `maxWarnings` counts warnings **after** the baseline is applied, so already-recorded warnings no longer consume the budget.

## CI

ngcompass exits with code `0` when analysis passes and a non-zero code when configured violations are found.

```yaml
- name: Run ngcompass
  run: ngcompass analyze --format sarif > results.sarif

- name: Upload SARIF
  if: always()
  uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

## Caching

ngcompass caches file discovery, execution plans, AST work, rule results, and full analysis output. Warm runs can reuse unchanged work instead of parsing and analyzing the entire project again.

```bash
ngcompass cache info
ngcompass cache clear
ngcompass analyze --force
```

## Package Architecture

ngcompass is published as a single unified `ngcompass` package structured as a modular monolith with explicit subpath exports and enforced internal module boundaries.

### Public Subpath Exports

| Export                | Responsibility                                                             |
| --------------------- | -------------------------------------------------------------------------- |
| `ngcompass`           | Main entry point (`defineConfig`, `createNgCompass`, `run`, core contracts) |
| `ngcompass/node`      | Programmatic Node.js API (`createNgCompass`, `defineConfig`)               |
| `ngcompass/rules`     | Built-in rules, presets, catalog, and rule registry                        |
| `ngcompass/reporters` | Console, JSON, SARIF, HTML, and UI reporters                               |
| `ngcompass/testing`   | In-memory ports, fake framework adapter, and rule test harness             |

### Internal Modules (`src/`)

| Module                   | Responsibility                                                           |
| ------------------------ | ------------------------------------------------------------------------ |
| `src/core`               | Shared domain contracts, diagnostic types, ports, and rule primitives    |
| `src/languages`          | TypeScript, Angular HTML template, and CSS/SCSS parsing                  |
| `src/frameworks/angular` | Angular metadata extraction, project model, and framework adapter        |
| `src/infrastructure`     | Filesystem, Git discovery, memory/disk cache, and runtime adapters       |
| `src/analysis`           | Execution planning, incremental filtering, AST traversal, and scheduling |
| `src/rules`              | Built-in Angular and shared rules, presets, catalog, and registry        |
| `src/reporters`          | Console, JSON, SARIF, HTML, UI, and unit diagram rendering               |
| `src/integrations`       | Reserved integration entrypoint (currently a placeholder)                |
| `src/application`        | Composition root, configuration loading, use cases, and worker pool      |
| `src/cli`                | CLI binary, command definitions, argument parsing, and exit handling     |
| `src/testing`            | In-memory test doubles and rule execution harness                        |

## Development

```bash
pnpm install
pnpm build
pnpm test
pnpm typecheck
```

Additional workspace checks:

```bash
pnpm smoke
pnpm validate:packages
pnpm prerelease:check
```

## Requirements

- Node.js `^20.19.0` or `>=22.12.0`
- TypeScript `>=5.0.0` as a peer dependency; use an Angular version compatible with your TypeScript version
- `@angular-devkit/schematics >=17.0.0` for the optional `ng add` integration
- pnpm for repository development

## Beta Notes

- Rule names, messages, and report layout may change before `1.0`.
- Template analysis is best-effort for highly dynamic templates.
- Validate ngcompass against your project before making it a required CI gate.
