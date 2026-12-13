import {
  debug,
  Err,
  Ok,
  time,
  timeEnd,
  type NormalizedAnalyzerConfig,
  type PresetConfig,
  type ResolvedRule,
  type ResolvedRulesMap,
  type Result,
  type RuleConfigFull,
  type RuleResolutionResult,
  type RulesConfig,
} from '../../core/index.js';
import { createBuiltinRuleRegistry } from '../catalog.js';
import type { RuleRegistry } from '../registry/rule-registry.js';
import { decideVersionGate } from './angular-version.js';
import { resolveExtendsChain, type PresetFileReader } from './loader.js';
import { applyOverrides, mergeRulesConfigs } from './merger.js';
import { isRuleEnabled } from './normalize.js';

export interface ResolveRulesOptions {
  readonly readPresetFile?: PresetFileReader;
  readonly registry?: RuleRegistry;
}

interface RuleEvaluationContext {
  readonly registry: RuleRegistry;
  readonly angularVersion: string | null;
  readonly userConfiguredRules: Readonly<Record<string, unknown>>;
}

interface ResolutionBuildSummary {
  readonly resolvedRules: Map<string, ResolvedRule>;
  readonly skippedByVersion: string[];
  readonly enabledCount: number;
  readonly disabledCount: number;
  readonly unknownRules: number;
}

type EvaluatedRule =
  | { readonly status: 'unknown' }
  | { readonly status: 'skipped-version' }
  | {
      readonly status: 'resolved';
      readonly rule: ResolvedRule;
      readonly enabled: boolean;
    };

function mergePresetAndUserRules(
  presets: ReadonlyArray<PresetConfig>,
  userRules: RulesConfig | undefined
): ReadonlyMap<string, RuleConfigFull> {
  const mergedPresetRules = mergeRulesConfigs(presets.map((p) => p.rules));
  debug('loader', `Merged preset rules: ${mergedPresetRules.size} rules`);

  const finalRules = applyOverrides(mergedPresetRules, userRules ?? {});
  debug('loader', `Final merged rules: ${finalRules.size} rules`);
  return finalRules;
}

function evaluateRuleEntry(
  ruleName: string,
  ruleConfig: RuleConfigFull,
  ctx: RuleEvaluationContext
): EvaluatedRule {
  if (!ctx.registry.has(ruleName)) {
    debug('loader', `Warning: Unknown rule "${ruleName}" (will be skipped)`);
    return { status: 'unknown' };
  }

  const metadata = ctx.registry.getMetadata(ruleName)!;
  const gate = decideVersionGate(
    metadata,
    ctx.angularVersion,
    Object.hasOwn(ctx.userConfiguredRules, ruleName)
  );

  if (gate === 'skip') {
    const msg = `Skipping "${ruleName}": requires Angular ${metadata.minAngularVersion}, detected ${ctx.angularVersion}`;
    debug('loader', msg);
    return { status: 'skipped-version' };
  }

  if (gate === 'invalid-floor') {
    const msg = `Warning: Rule "${ruleName}" declares an unparseable minAngularVersion ("${metadata.minAngularVersion}") and will always run`;
    debug('loader', msg);
  }

  return {
    status: 'resolved',
    rule: {
      name: ruleName,
      severity: ruleConfig.severity,
      options: ruleConfig.options ?? {},
      metadata,
    },
    enabled: isRuleEnabled(ruleConfig),
  };
}

function buildResolvedRules(
  finalRules: ReadonlyMap<string, RuleConfigFull>,
  ctx: RuleEvaluationContext
): ResolutionBuildSummary {
  const resolvedRules = new Map<string, ResolvedRule>();
  const skippedByVersion: string[] = [];
  let enabledCount = 0;
  let disabledCount = 0;
  let unknownRules = 0;

  for (const [ruleName, ruleConfig] of finalRules) {
    const evaluated = evaluateRuleEntry(ruleName, ruleConfig, ctx);
    if (evaluated.status === 'unknown') {
      unknownRules++;
      continue;
    }
    if (evaluated.status === 'skipped-version') {
      skippedByVersion.push(ruleName);
      continue;
    }
    resolvedRules.set(ruleName, evaluated.rule);
    enabledCount += evaluated.enabled ? 1 : 0;
    disabledCount += evaluated.enabled ? 0 : 1;
  }

  return {
    resolvedRules,
    skippedByVersion,
    enabledCount,
    disabledCount,
    unknownRules,
  };
}

function logResolutionSummary(
  summary: ResolutionBuildSummary,
  resolutionTime: number
): void {
  debug('loader', 'Rule resolution complete:');
  debug('loader', `  Total rules: ${summary.resolvedRules.size}`);
  debug('loader', `  Enabled: ${summary.enabledCount}`);
  debug('loader', `  Disabled: ${summary.disabledCount}`);
  debug('loader', `  Unknown (skipped): ${summary.unknownRules}`);
  debug(
    'loader',
    `  Skipped by Angular version: ${summary.skippedByVersion.length}`
  );
  debug('loader', `  Resolution time: ${resolutionTime.toFixed(1)}ms`);
}

function buildResolutionResult(
  summary: ResolutionBuildSummary,
  presets: ReadonlyArray<PresetConfig>,
  resolutionTime: number
): RuleResolutionResult {
  return {
    rules: summary.resolvedRules,
    metadata: {
      totalRules: summary.resolvedRules.size,
      enabledRules: summary.enabledCount,
      disabledRules: summary.disabledCount,
      presetsLoaded: presets.map((p) => p.name),
      resolutionTime,
      skippedByVersion: summary.skippedByVersion,
    },
  };
}

async function executeRuleResolution(
  config: NormalizedAnalyzerConfig,
  configDir: string,
  options?: ResolveRulesOptions
): Promise<Result<RuleResolutionResult>> {
  debug('loader', `Resolving extends: ${JSON.stringify(config.extends)}`);
  const presetsResult = await resolveExtendsChain(config.extends, {
    configDir,
    readPresetFile: options?.readPresetFile,
  });
  if (!presetsResult.ok) {
    timeEnd('rule-resolution');
    return presetsResult;
  }

  const presets = presetsResult.data;
  debug('loader', `Loaded ${presets.length} preset(s)`);

  const finalRules = mergePresetAndUserRules(
    presets,
    config.rules as RulesConfig | undefined
  );
  const summary = buildResolvedRules(finalRules, {
    registry: options?.registry ?? createBuiltinRuleRegistry(),
    angularVersion: config.angularVersion,
    userConfiguredRules: config.rules ?? {},
  });
  const resolutionTime = timeEnd('rule-resolution');
  logResolutionSummary(summary, resolutionTime);

  return Ok(buildResolutionResult(summary, presets, resolutionTime));
}

export async function resolveRules(
  config: NormalizedAnalyzerConfig,
  configDir: string,
  options?: ResolveRulesOptions
): Promise<Result<RuleResolutionResult>> {
  time('rule-resolution');
  debug('loader', 'Starting rule resolution');

  try {
    return await executeRuleResolution(config, configDir, options);
  } catch (error) {
    timeEnd('rule-resolution');
    return Err(
      new Error(`Rule resolution failed: ${(error as Error).message}`)
    );
  }
}

export function getEnabledRules(
  resolvedRules: ResolvedRulesMap
): ResolvedRulesMap {
  const enabled = new Map<string, ResolvedRule>();
  for (const [name, rule] of resolvedRules) {
    if (rule.severity !== 'off') enabled.set(name, rule);
  }
  return enabled;
}

export function getRulesByCategory(
  resolvedRules: ResolvedRulesMap
): ReadonlyMap<string, ReadonlyArray<ResolvedRule>> {
  const byCategory = new Map<string, ResolvedRule[]>();
  for (const rule of resolvedRules.values()) {
    const category = rule.metadata.category;
    const rules = byCategory.get(category) ?? [];
    rules.push(rule);
    byCategory.set(category, rules);
  }
  return byCategory;
}

export function getRulesByDependencyType(
  resolvedRules: ResolvedRulesMap
): ReadonlyMap<string, ReadonlyArray<ResolvedRule>> {
  const byType = new Map<string, ResolvedRule[]>();
  for (const rule of resolvedRules.values()) {
    const depType = rule.metadata.dependencyType;
    const rules = byType.get(depType) ?? [];
    rules.push(rule);
    byType.set(depType, rules);
  }
  return byType;
}
