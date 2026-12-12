# Changelog

All notable changes to this project will be documented in this file.

## 0.3.0

### Changed

- Consolidated all legacy `@ngcompass/*` workspace packages into a single `ngcompass` package with explicit subpath exports (`ngcompass`, `ngcompass/node`, `ngcompass/rules`, `ngcompass/reporters`, `ngcompass/testing`).
- Completed the modular-monolith architecture redesign with explicit composition root (`createNgCompass`), instance-based `RuleRegistry` and `AnalysisSession`, framework-neutral artifact providers, and enforced internal module boundaries.
- Migrated all built-in rules to declarative `RuleDefinition` modules with single-pass execution and typed capabilities.
- Updated `ngcompass init` and `ng add ngcompass` config templates to import `defineConfig` directly from `'ngcompass'` (while keeping `@ngcompass/config` aliased for backward compatibility).
- Refined console diagnostic formatting (syntax highlighting and terminal theming) and HTML report presentation.

### Added

- In-memory testing utilities exported via `ngcompass/testing`.
- Automated architecture boundary, function-anatomy, and packed-tarball smoke validation gates.

## 0.2.6-beta - Previous beta release

This file is not a complete historical release log. For releases since the initial beta, consult the published package history and repository tags; future release notes should be generated from Changesets.

## 0.0.1-beta.0 - Initial beta notes

### Added

- SARIF output for CI code scanning integrations.
- Branded HTML reports with issue, warning, and parse-error iconography.
- HTML reporter regression coverage for branding, escaping, parse errors, and clean scans.
- CI smoke checks for packaged CLI commands, colorless output, initialization, and exit codes.

### Changed

- Release dry-run now builds through the production release path before validating packaged files.
- Documented runtime support now matches package engine requirements.
