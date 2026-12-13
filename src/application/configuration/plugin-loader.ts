import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PACKAGE_VERSION, debug, warn } from '../../core/index.js';
import type {
  PluginManifest,
  RulePlugin,
  RuleRegistry,
} from '../../core/index.js';
import type { EngineCapabilities } from './models/index.js';

export type { EngineCapabilities } from './models/index.js';

export interface LoadPluginsInput {
  readonly plugins: readonly string[];
  readonly configDir: string;
  readonly registry: RuleRegistry;
  readonly capabilities?: EngineCapabilities;
}

interface PluginLoadContext {
  readonly requireFn: NodeJS.Require;
  readonly capabilities: EngineCapabilities;
  readonly registry: RuleRegistry;
}

const DEFAULT_CAPABILITIES: EngineCapabilities = {
  typeCheckingEnabled: false,
  templateASTEnabled: true,
  cssASTEnabled: true,
};

export async function loadPlugins(input: LoadPluginsInput): Promise<void> {
  if (input.plugins.length === 0) return;

  debug(
    'plugin-loader',
    `Initializing loader for ${input.plugins.length} plugin(s) at ${input.configDir}`
  );

  const context: PluginLoadContext = {
    requireFn: createRequire(path.join(input.configDir, 'package.json')),
    capabilities: input.capabilities ?? DEFAULT_CAPABILITIES,
    registry: input.registry,
  };

  const errors: string[] = [];
  for (const pluginRef of input.plugins) {
    const error = await loadSinglePlugin(pluginRef, context);
    if (error) errors.push(`- "${pluginRef}": ${error}`);
  }

  if (errors.length > 0) {
    throw new Error(
      `[ngcompass] Plugin Load Failure:\n${errors.join('\n')}\n` +
        `Ensure plugins are installed and satisfy version requirements.`
    );
  }
}

async function loadSinglePlugin(
  pluginRef: string,
  context: PluginLoadContext
): Promise<string | null> {
  try {
    const resolved = resolvePluginPath(pluginRef, context.requireFn);
    const rawExport = await importPluginModule(resolved);
    const pluginList: unknown[] = Array.isArray(rawExport)
      ? rawExport
      : [rawExport];

    const registered = registerPluginList(pluginList, pluginRef, context);
    debug(
      'plugin-loader',
      `Plugin "${pluginRef}" processed: ${registered} rules active.`
    );
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

function registerPluginList(
  pluginList: readonly unknown[],
  pluginRef: string,
  context: PluginLoadContext
): number {
  let registered = 0;
  for (const plugin of pluginList) {
    if (registerPluginEntry(plugin, pluginRef, context)) registered++;
  }
  return registered;
}

function registerPluginEntry(
  plugin: unknown,
  pluginRef: string,
  context: PluginLoadContext
): boolean {
  if (!isValidPlugin(plugin)) {
    warn(
      'plugin-loader',
      `Plugin "${pluginRef}" exported an invalid structure. Skipping.`
    );
    return false;
  }

  validatePluginManifest(plugin, pluginRef, context.capabilities);
  context.registry.register(plugin);
  debug('plugin-loader', `❯ Registered Rule: ${plugin.name}`);
  return true;
}

function validatePluginManifest(
  plugin: RulePlugin,
  pluginRef: string,
  capabilities: EngineCapabilities
): void {
  if (!plugin.manifest) {
    warn(
      'plugin-loader',
      `Plugin "${pluginRef}" is missing a manifest. Please update for future compatibility.`
    );
    return;
  }

  const error = validateManifestCompatibility(plugin.manifest, capabilities);
  if (error) throw new Error(error);
  debug(
    'plugin-loader',
    `❯ Validated: ${plugin.manifest.name}@${plugin.manifest.version}`
  );
}

function resolvePluginPath(
  pluginRef: string,
  requireFn: NodeJS.Require
): string {
  try {
    return requireFn.resolve(pluginRef);
  } catch {
    return pluginRef;
  }
}

async function importPluginModule(resolvedPath: string): Promise<unknown> {
  const specifier = path.isAbsolute(resolvedPath)
    ? pathToFileURL(resolvedPath).href
    : resolvedPath;
  const module = await import(specifier);
  return (module as { default?: unknown }).default ?? module;
}

function isValidPlugin(value: unknown): value is RulePlugin {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  const handler = p.handler as { handle?: unknown } | undefined;
  return (
    typeof p.name === 'string' &&
    p.name.length > 0 &&
    typeof handler?.handle === 'function'
  );
}

function validateManifestCompatibility(
  manifest: PluginManifest,
  capabilities: EngineCapabilities
): string | null {
  const currentVersion = PACKAGE_VERSION.replace(/^v/, '');
  const rangeError = checkVersionRange(currentVersion, manifest);
  if (rangeError) return rangeError;

  const capabilityChecks = [
    {
      key: 'requiresTypeInfo',
      current: capabilities.typeCheckingEnabled,
      label: 'Type Information',
    },
    {
      key: 'requiresTemplateAST',
      current: capabilities.templateASTEnabled,
      label: 'Template AST',
    },
    {
      key: 'requiresCssAST',
      current: capabilities.cssASTEnabled,
      label: 'CSS AST',
    },
  ] as const;

  for (const check of capabilityChecks) {
    if (manifest.capabilities?.[check.key] && !check.current) {
      return `Plugin "${manifest.name}@${manifest.version}" requires ${check.label} support, which is currently disabled.`;
    }
  }

  return null;
}

type VersionTuple = [number, number, number];

const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/;
const CONSTRAINT_RE = /^(>=|<=|>|<|=|==)(\d+\.\d+\.\d+.*)$/;

const VERSION_OPERATORS: Readonly<Record<string, (diff: number) => boolean>> = {
  '>=': (diff) => diff >= 0,
  '<=': (diff) => diff <= 0,
  '>': (diff) => diff > 0,
  '<': (diff) => diff < 0,
  '=': (diff) => diff === 0,
  '==': (diff) => diff === 0,
};

function parseVersion(v: string): VersionTuple | null {
  const match = v.trim().match(VERSION_RE);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareVersions(a: VersionTuple, b: VersionTuple): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

function expandCaretRange(base: string): string | null {
  const parsed = parseVersion(base);
  return parsed ? `>=${base} <${parsed[0] + 1}.0.0` : null;
}

function satisfiesConstraint(current: VersionTuple, constraint: string): boolean {
  const match = constraint.match(CONSTRAINT_RE);
  if (!match) return true;

  const required = parseVersion(match[2]);
  if (!required) return true;

  const comparator = VERSION_OPERATORS[match[1]];
  return comparator ? comparator(compareVersions(current, required)) : true;
}

function checkVersionRange(
  currentVersion: string,
  manifest: PluginManifest
): string | null {
  const trimmed = manifest.engineVersionRange.trim();
  if (!trimmed || trimmed === '*') return null;

  const current = parseVersion(currentVersion);
  const expanded = trimmed.startsWith('^')
    ? expandCaretRange(trimmed.slice(1))
    : trimmed;
  if (!current || !expanded) return null;

  for (const constraint of expanded.split(/\s+/).filter(Boolean)) {
    if (!satisfiesConstraint(current, constraint)) {
      return `Plugin "${manifest.name}@${manifest.version}" requires engine "${manifest.engineVersionRange}", found "${currentVersion}".`;
    }
  }

  return null;
}
