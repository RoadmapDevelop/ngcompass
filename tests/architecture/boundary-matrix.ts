/**
 * @fileoverview Single-package Allowed Dependency Matrix rules for ARC-03 / ARC-33
 * boundary enforcement, derived from docs/initiative/redesign/folder-structure.md §4.
 */

export const FS_SPECIFIERS: ReadonlySet<string> = new Set([
  'fs',
  'fs/promises',
  'node:fs',
  'node:fs/promises',
]);

export interface ModuleBoundaryRule {
  readonly allowedModules: ReadonlySet<string>;
  readonly forbidFs: boolean;
  readonly forbidAngular: boolean;
  readonly forbidConsole?: boolean;
}

export const MODULE_BOUNDARY_RULES: Readonly<
  Record<string, ModuleBoundaryRule>
> = {
  core: {
    allowedModules: new Set(),
    forbidFs: true,
    forbidAngular: true,
  },
  languages: {
    allowedModules: new Set(['core']),
    forbidFs: true,
    forbidAngular: true,
  },
  'frameworks/angular': {
    allowedModules: new Set(['core', 'languages']),
    forbidFs: true,
    forbidAngular: false,
  },
  analysis: {
    allowedModules: new Set(['core', 'languages']),
    forbidFs: true,
    forbidAngular: true,
  },
  rules: {
    allowedModules: new Set(['core', 'languages', 'frameworks/angular']),
    forbidFs: true,
    forbidAngular: false,
    forbidConsole: true,
  },
  infrastructure: {
    allowedModules: new Set(['core', 'analysis']),
    forbidFs: false,
    forbidAngular: true,
  },
  reporters: {
    allowedModules: new Set(['core']),
    forbidFs: true,
    forbidAngular: true,
  },
  integrations: {
    allowedModules: new Set(['core']),
    forbidFs: true,
    forbidAngular: true,
  },
  application: {
    allowedModules: new Set([
      'core',
      'analysis',
      'languages',
      'frameworks/angular',
      'rules',
      'infrastructure',
      'reporters',
      'integrations',
    ]),
    forbidFs: false,
    forbidAngular: false,
  },
  cli: {
    allowedModules: new Set([
      'application',
      'core',
      'reporters',
      'infrastructure',
    ]),
    forbidFs: false,
    forbidAngular: true,
  },
  testing: {
    allowedModules: new Set([
      'core',
      'analysis',
      'languages',
      'frameworks/angular',
      'application',
    ]),
    forbidFs: true,
    forbidAngular: false,
  },
  root: {
    allowedModules: new Set([
      'core',
      'analysis',
      'languages',
      'frameworks/angular',
      'rules',
      'infrastructure',
      'reporters',
      'integrations',
      'application',
      'cli',
      'testing',
    ]),
    forbidFs: true,
    forbidAngular: true,
  },
};

export function isForbiddenExternalSpecifier(
  rule: ModuleBoundaryRule,
  specifier: string
): boolean {
  if (specifier.startsWith('@ngcompass/')) return true;
  if (rule.forbidFs && FS_SPECIFIERS.has(specifier)) return true;
  if (rule.forbidAngular && specifier.startsWith('@angular/')) return true;
  return false;
}

export function isAllowedModuleDependency(
  fromModule: string,
  toModule: string
): boolean {
  if (fromModule === toModule) return true;
  const rule = MODULE_BOUNDARY_RULES[fromModule];
  if (!rule) return false;
  return rule.allowedModules.has(toModule);
}
