import {
  eraseRuleDefinition,
  type RuleAstRequirements,
  type RuleDefinition,
  type RuleListEntry,
  type RuleMetadata,
  type RuleRegistryEntry,
} from '../../core/index.js';
import type { RegisterOptions, RulePlugin } from '../models/index.js';

const DEFAULT_RULE_CONFIG = { severity: 'warn' as const, options: {} };

type OptionalAstRequirementKey = Exclude<keyof RuleAstRequirements, 'tsAst'>;

const CAPABILITY_REQUIREMENT_KEYS: ReadonlyMap<
  string,
  OptionalAstRequirementKey
> = new Map([
  ['angular.template.ast', 'htmlAst'],
  ['style.ast', 'cssAst'],
  ['angular.type-checker', 'typeChecker'],
  ['angular.project', 'projectContext'],
]);

function deriveAstRequirements(
  definition: RuleDefinition<unknown, unknown>
): RuleAstRequirements {
  const requirements: { -readonly [K in keyof RuleAstRequirements]?: boolean } & {
    tsAst: boolean;
  } = { tsAst: true };

  for (const req of definition.requirements.capabilities) {
    if (req.optional) continue;
    const key = CAPABILITY_REQUIREMENT_KEYS.get(req.token.id);
    if (key) requirements[key] = true;
  }

  return requirements;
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
  private readonly _handlers = new Map<string, unknown>();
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
    const typed = eraseRuleDefinition(definition);
    this._definitions.set(definition.id, typed);
    this._meta.set(definition.id, definitionToRuleMetadata(typed));
  }

  get(name: string): unknown {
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

  getAll(): ReadonlyMap<string, unknown> {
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
          meta?.description ??
          `Rule: ${name}`,
        domain: meta?.category ?? 'general',
        severity: definition?.meta.defaultSeverity ?? 'warn',
        presets: definition?.meta.presets ? [...definition.meta.presets] : [],
      });
    }
    return entries;
  }
}

export function getRuleListEntries(registry: RuleRegistry): RuleListEntry[] {
  return registry.getListEntries();
}
