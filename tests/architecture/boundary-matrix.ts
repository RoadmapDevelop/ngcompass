/**
 * @fileoverview Allowed Dependency Matrix rules for ARC-03 boundary enforcement,
 * derived from docs/initiative/redesign/folder-structure.md §4.
 */

export const FS_SPECIFIERS: ReadonlySet<string> = new Set([
  'fs',
  'fs/promises',
  'node:fs',
  'node:fs/promises',
]);

export interface PackageBoundaryRule {
  readonly forbiddenPackages: ReadonlySet<string>;
  readonly forbidFs: boolean;
  readonly forbidAngular: boolean;
}

export const PACKAGE_BOUNDARY_RULES: Readonly<
  Record<string, PackageBoundaryRule>
> = {
  common: {
    forbiddenPackages: new Set([
      '@ngcompass/ast',
      '@ngcompass/baseline',
      '@ngcompass/cache',
      '@ngcompass/cli',
      '@ngcompass/config',
      '@ngcompass/engine',
      '@ngcompass/planner',
      '@ngcompass/reporters',
      '@ngcompass/rules',
      '@ngcompass/scanner',
    ]),
    forbidFs: true,
    forbidAngular: true,
  },
  core: {
    forbiddenPackages: new Set(['@ngcompass/']),
    forbidFs: true,
    forbidAngular: true,
  },
  ast: {
    forbiddenPackages: new Set([
      '@ngcompass/baseline',
      '@ngcompass/cache',
      '@ngcompass/cli',
      '@ngcompass/config',
      '@ngcompass/engine',
      '@ngcompass/planner',
      '@ngcompass/reporters',
      '@ngcompass/rules',
      '@ngcompass/scanner',
    ]),
    forbidFs: false,
    forbidAngular: false,
  },
  scanner: {
    forbiddenPackages: new Set([
      '@ngcompass/cli',
      '@ngcompass/engine',
      '@ngcompass/planner',
      '@ngcompass/reporters',
      '@ngcompass/rules',
    ]),
    forbidFs: false,
    forbidAngular: true,
  },
  cache: {
    forbiddenPackages: new Set([
      '@ngcompass/cli',
      '@ngcompass/engine',
      '@ngcompass/planner',
      '@ngcompass/reporters',
      '@ngcompass/rules',
    ]),
    forbidFs: false,
    forbidAngular: true,
  },
  baseline: {
    forbiddenPackages: new Set([
      '@ngcompass/cache',
      '@ngcompass/cli',
      '@ngcompass/engine',
      '@ngcompass/planner',
      '@ngcompass/reporters',
      '@ngcompass/rules',
    ]),
    forbidFs: false,
    forbidAngular: true,
  },
  config: {
    forbiddenPackages: new Set([
      '@ngcompass/cli',
      '@ngcompass/engine',
      '@ngcompass/planner',
      '@ngcompass/reporters',
    ]),
    forbidFs: false,
    forbidAngular: true,
  },
  planner: {
    forbiddenPackages: new Set([
      '@ngcompass/cli',
      '@ngcompass/engine',
      '@ngcompass/reporters',
      '@ngcompass/rules',
    ]),
    forbidFs: true,
    forbidAngular: false,
  },
  engine: {
    forbiddenPackages: new Set([
      '@ngcompass/cli',
      '@ngcompass/reporters',
      '@ngcompass/rules',
    ]),
    forbidFs: true,
    forbidAngular: false,
  },
  rules: {
    // @ngcompass/engine will be added here in ARC-30 once all 48 rules migrate to core RuleDefinition.
    forbiddenPackages: new Set([
      '@ngcompass/baseline',
      '@ngcompass/cache',
      '@ngcompass/cli',
      '@ngcompass/config',
      '@ngcompass/planner',
      '@ngcompass/reporters',
      '@ngcompass/scanner',
    ]),
    forbidFs: true,
    forbidAngular: false,
  },
  reporters: {
    forbiddenPackages: new Set([
      '@ngcompass/cache',
      '@ngcompass/cli',
      '@ngcompass/engine',
      '@ngcompass/planner',
      '@ngcompass/rules',
      '@ngcompass/scanner',
    ]),
    forbidFs: true,
    forbidAngular: true,
  },
};

export function isForbiddenSpecifier(
  rule: PackageBoundaryRule,
  specifier: string
): boolean {
  if (rule.forbidFs && FS_SPECIFIERS.has(specifier)) return true;
  if (rule.forbidAngular && specifier.startsWith('@angular/')) return true;
  for (const pkg of rule.forbiddenPackages) {
    if (specifier === pkg || specifier.startsWith(`${pkg}/`)) return true;
  }
  return false;
}
