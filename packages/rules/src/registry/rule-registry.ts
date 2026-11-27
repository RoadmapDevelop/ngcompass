import type {
  RuleAstRequirements,
  RuleDefinition,
  RuleListEntry,
  RuleMetadata,
  RuleRegistryEntry,
} from '@ngcompass/common';
import type { RuleHandler } from '@ngcompass/engine';
import type { RegisterOptions, RulePlugin } from '../models/index.js';
import { RECOMMENDATIONS } from '../recommendations.js';
import { getPresetsForRule } from '../presets/index.js';
import { allPreset } from '../presets/all.js';

const DEFAULT_RULE_CONFIG = { severity: 'warn' as const, options: {} };

function deriveAstRequirements(
  definition: RuleDefinition<unknown, unknown>
): RuleAstRequirements {
  let htmlAst = false;
  let cssAst = false;
  let typeChecker = false;
  let projectContext = false;

  for (const req of definition.requirements.capabilities) {
    if (req.optional) continue;
    if (req.token.id === 'angular.template.ast') htmlAst = true;
    else if (req.token.id === 'style.ast') cssAst = true;
    else if (req.token.id === 'angular.type-checker') typeChecker = true;
    else if (req.token.id === 'angular.project') projectContext = true;
  }

  return {
    tsAst: true,
    ...(htmlAst ? { htmlAst: true } : {}),
    ...(cssAst ? { cssAst: true } : {}),
    ...(typeChecker ? { typeChecker: true } : {}),
    ...(projectContext ? { projectContext: true } : {}),
  };
}

function definitionToRuleMetadata(
  definition: RuleDefinition<unknown, unknown>
): RuleMetadata {
  return {
    name: definition.id,
    description: definition.meta.description || `Rule: ${definition.id}`,
    category: definition.meta.category,
    dependencyType: definition.requirements.dependencyType ?? 'component',
    requires: deriveAstRequirements(definition),
    filePatterns: definition.requirements.filePatterns,
    minAngularVersion: definition.requirements.framework?.minVersion,
  };
}

export class RuleRegistry {
  private readonly _handlers = new Map<string, RuleHandler<unknown>>();
  private readonly _definitions = new Map<
    string,
    RuleDefinition<unknown, unknown>
  >();
  private readonly _meta = new Map<string, Partial<RuleMetadata>>();
  private readonly _order: string[] = [];

  constructor(plugins: readonly RulePlugin[] = []) {
    for (const plugin of plugins) {
      this.register(plugin);
    }
  }

  private assertNotDuplicate(name: string, opts: RegisterOptions): void {
    const exists = this._handlers.has(name) || this._definitions.has(name);
    if (exists && !opts.allowOverride) {
      throw new Error(
        `[ngcompass] Rule "${name}" is already registered. ` +
          `Use allowOverride: true to replace an existing rule intentionally.`
      );
    }
    if (!exists) {
      this._order.push(name);
    }
  }

  register(plugin: RulePlugin, opts: RegisterOptions = {}): void {
    this.assertNotDuplicate(plugin.name, opts);
    this._definitions.delete(plugin.name);
    this._handlers.set(plugin.name, plugin.handler);
    if (plugin.meta) {
      this._meta.set(plugin.name, plugin.meta);
    }
  }

  registerDefinition<TOptions, TNode>(
    definition: RuleDefinition<TOptions, TNode>,
    opts: RegisterOptions = {}
  ): void {
    this.assertNotDuplicate(definition.id, opts);
    this._handlers.delete(definition.id);
    const typed = definition as unknown as RuleDefinition<unknown, unknown>;
    this._definitions.set(definition.id, typed);
    this._meta.set(definition.id, definitionToRuleMetadata(typed));
  }

  get(name: string): RuleHandler<unknown> | undefined {
    return this._handlers.get(name);
  }

  getDefinition(name: string): RuleDefinition<unknown, unknown> | undefined {
    return this._definitions.get(name);
  }

  has(name: string): boolean {
    return this._definitions.has(name) || this._handlers.has(name);
  }

  getRuleNames(): ReadonlyArray<string> {
    return [...this._order];
  }

  getAll(): ReadonlyMap<string, RuleHandler<unknown>> {
    return this._handlers;
  }

  getAllDefinitions(): ReadonlyMap<string, RuleDefinition<unknown, unknown>> {
    return this._definitions;
  }

  getMeta(name: string): Partial<RuleMetadata> | undefined {
    return this._meta.get(name);
  }

  getMetadata(name: string): RuleMetadata | undefined {
    const definition = this._definitions.get(name);
    if (definition) return definitionToRuleMetadata(definition);
    if (!this._handlers.has(name)) return undefined;
    const overrides = this._meta.get(name) ?? {};
    return {
      name,
      description: overrides.description ?? `Rule: ${name}`,
      category: overrides.category ?? 'general',
      dependencyType: overrides.dependencyType ?? 'standalone',
      requires: { tsAst: true, ...overrides.requires },
      filePatterns: overrides.filePatterns,
      minAngularVersion: overrides.minAngularVersion,
    };
  }

  getRegistryEntry(name: string): RuleRegistryEntry | undefined {
    const metadata = this.getMetadata(name);
    if (!metadata) return undefined;
    return { name, metadata, defaultConfig: DEFAULT_RULE_CONFIG };
  }

  toReadonlyMap(): ReadonlyMap<string, RuleRegistryEntry> {
    const map = new Map<string, RuleRegistryEntry>();
    for (const name of this._order) {
      const entry = this.getRegistryEntry(name);
      if (entry) map.set(name, entry);
    }
    return map;
  }

  get size(): number {
    return this._order.length;
  }

  getListEntries(): RuleListEntry[] {
    const entries: RuleListEntry[] = [];
    for (const name of this.getRuleNames()) {
      const definition = this._definitions.get(name);
      const meta = this.getMetadata(name);
      entries.push({
        name,
        description:
          definition?.meta.recommendation ??
          RECOMMENDATIONS[name] ??
          meta?.description ??
          `Rule: ${name}`,
        domain: meta?.category ?? 'general',
        severity:
          definition?.meta.defaultSeverity ??
          (allPreset.rules as Record<string, string>)[name] ??
          'warn',
        presets: definition?.meta.presets
          ? [...definition.meta.presets]
          : getPresetsForRule(name),
      });
    }
    return entries;
  }
}

export function getRuleListEntries(registry: RuleRegistry): RuleListEntry[] {
  return registry.getListEntries();
}
